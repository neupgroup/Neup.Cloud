'use server';

import { runCommandOnServer } from '@/services/server/ssh';
import { executeCommand, executeQuickCommand } from '@/services/server/commands/run/service';
import { createContinuitySession, sendContinuityCommand } from '@/services/server/continuity-service';
import { getAcmeDnsSession, initLiveSession, setAcmeDnsSession } from '@/services/server/commands/live/service';
import { getServerForRunner } from '@/services/server/server-service';
import { getServerPublicIp as getServerPublicIpLogic } from '@/services/webservices/service';
import { generateNginxConfigFromContext as generateNginxConfigFromContextLogic } from '@/services/webservices/nginx/config-generator';

const SSL_CERTIFICATES_DIR = '/.neup/certificates/ssl';

export interface SubPath {
    id: string;
    path: string;
    action: 'serve-local' | 'return-404';
}

export interface ProxySettings {
    setHost?: boolean;
    setRealIp?: boolean;
    setForwardedFor?: boolean;
    setForwardedProto?: boolean;
    upgradeWebSocket?: boolean;
    customHeaders?: { key: string; value: string; id: string }[];
}

export interface PathRule {
    id: string;
    path: string;
    clientMaxBodySizeEnabled?: boolean;
    clientMaxBodySize?: string;
    action: 'proxy' | 'alias' | 'return-404' | 'redirect-301' | 'redirect-302' | 'redirect-307' | 'redirect-308';
    proxyTarget?: 'remote-server' | 'local-port';
    serverId?: string;
    serverName?: string;
    serverIp?: string;
    port?: string;
    localPort?: string;
    aliasPath?: string;
    proxySettings?: ProxySettings;
    subPaths?: SubPath[];
    redirectTarget?: string;
    passParameters?: boolean;
}

export interface DomainRedirect {
    id: string;
    subdomain?: string;
    domainId: string;
    domainName: string;
    redirectTarget: string;
}

export interface DomainBlock {
    id: string;
    domainId: string;
    domainName: string;
    subdomain?: string;
    domainPath?: string;
    clientMaxBodySizeEnabled?: boolean;
    clientMaxBodySize?: string;
    httpsRedirection: boolean;
    sslEnabled: boolean;
    sslCertificateFile?: string; // e.g. "example.com.pem", "my-cert.pem"
    pathRules: PathRule[];
}

export interface NginxConfiguration {
    serverIp: string;
    configName: string;
    blocks: DomainBlock[];
    domainRedirects?: DomainRedirect[];
    updatedAt?: any;
}

type GenerateNginxConfigResult =
    | { success: true; config: string; error?: undefined }
    | { success: false; error: string; config?: undefined };

function normalizeWildcardDomains(domains: string[]) {
    const safeDomains = domains.map(d => d.trim()).filter(d => d);
    const wildcardDomains = safeDomains.filter((domain) => domain.startsWith('*.'));

    if (wildcardDomains.length === 0) {
        return Array.from(new Set(safeDomains));
    }

    const normalizedDomains: string[] = [];
    for (const wildcardDomain of wildcardDomains) {
        const baseDomain = wildcardDomain.slice(2);
        normalizedDomains.push(baseDomain, wildcardDomain);
    }

    return Array.from(new Set(normalizedDomains));
}

/**
 * Fetch the public IP of a server by running a command on it
 */
export async function getServerPublicIp(serverId: string, accountId?: string) {
    return getServerPublicIpLogic(serverId, accountId);
}

/**
 * Generate Nginx configuration file content from current context/form state
 * This allows generating config without requiring saved configuration
 */
export async function generateNginxConfigFromContext(config: NginxConfiguration): Promise<GenerateNginxConfigResult> {
    try {
        return generateNginxConfigFromContextLogic(config);
    } catch (error: any) {
        console.error('Error generating nginx config from context:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Delete Nginx configuration from the server
 * Removes from both sites-available and sites-enabled, then reloads nginx
 */
export async function deleteNginxConfig(serverId: string, configName: string, accountId?: string) {
    try {
        const server = await getServerForRunner(serverId, accountId);
        if (!server) {
            return { success: false, error: 'Server not found' };
        }

        if (!server.username) {
            return {
                success: false,
                error: 'Server credentials not configured'
            };
        }

        const host = server.publicIp || server.privateIp;
        if (!host) {
            return { success: false, error: 'Server is missing a reachable IP address' };
        }

        // Prevent deletion of default config
        if (configName === 'default') {
            return {
                success: false,
                error: 'Cannot delete default configuration'
            };
        }

        // Delete config from both sites-enabled and sites-available, then reload nginx
        const deleteCommand = `
            sudo rm -f /etc/nginx/sites-enabled/${configName} && \
            sudo rm -f /etc/nginx/sites-available/${configName} && \
            sudo nginx -t && \
            sudo systemctl reload nginx
        `;

        const result = await runCommandOnServer(
            host,
            server.username,
            server.privateKey,
            deleteCommand,
            undefined,
            undefined,
            false
        );

        if (result.code !== 0) {
            return {
                success: false,
                error: `Deletion failed: ${result.stderr}`
            };
        }

        return {
            success: true,
            message: `Nginx configuration '${configName}' deleted and nginx reloaded successfully`,
            output: result.stdout
        };
    } catch (error: any) {
        console.error('Error deleting nginx config:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Deploy the generated Nginx configuration to the server
 */
export async function deployNginxConfig(serverId: string, configContent?: string, configName?: string, accountId?: string) {
    try {
        const finalConfig = configContent;

        if (!finalConfig) {
            return {
                success: false,
                error: 'No nginx configuration content provided'
            };
        }

        const server = await getServerForRunner(serverId, accountId);
        if (!server) {
            return { success: false, error: 'Server not found' };
        }

        if (!server.username) {
            return {
                success: false,
                error: 'Server credentials not configured'
            };
        }

        const host = server.publicIp || server.privateIp;
        if (!host) {
            return { success: false, error: 'Server is missing a reachable IP address' };
        }

        // Determine file name (default to 'default' if not provided)
        const siteName = configName || 'default';
        const configFileName = `/tmp/nginx-${serverId}-${siteName}.conf`;

        // Escape the config content for shell
        const escapedConfig = finalConfig.replace(/'/g, "'\\''");

        // Deploy the config
        // 1. Remove previous config files if they exist (from both sites-enabled and sites-available)
        // 2. Also remove .conf variant if we are deploying a name without extension (to avoid dangling symlinks/conflicts)
        // 3. Write new config to temp file
        // 4. Move to sites-available with the specific name
        // 5. Create symlink to sites-enabled
        // 6. Test config with nginx -t
        // 7. Restart nginx to apply changes

        let cleanupExtra = '';
        if (!siteName.endsWith('.conf')) {
            cleanupExtra = `sudo rm -f /etc/nginx/sites-enabled/${siteName}.conf && sudo rm -f /etc/nginx/sites-available/${siteName}.conf && `;
        }

        const deployCommand = `
            ${cleanupExtra}
            sudo rm -f /etc/nginx/sites-enabled/${siteName} && \
            sudo rm -f /etc/nginx/sites-available/${siteName} && \
            echo '${escapedConfig}' > ${configFileName} && \
            sudo cp ${configFileName} /etc/nginx/sites-available/${siteName} && \
            sudo ln -sf /etc/nginx/sites-available/${siteName} /etc/nginx/sites-enabled/${siteName} && \
            sudo nginx -t && \
            sudo systemctl restart nginx
        `;

        const result = await runCommandOnServer(
            host,
            server.username,
            server.privateKey,
            deployCommand,
            undefined,
            undefined,
            false // Use enhanced runner (with swap) for deployment
        );

        if (result.code !== 0) {
            return {
                success: false,
                error: `Deployment failed: ${result.stderr}`
            };
        }

        return {
            success: true,
            message: `Nginx configuration '${siteName}' deployed and reloaded successfully`,
            output: result.stdout
        };
    } catch (error: any) {
        console.error('Error deploying nginx config:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Generate SSL certificate using Certbot
 */
/**
 * Generate SSL certificate using Certbot
 * Supports HTTP (default) and DNS (for wildcards) validation
 */
export async function generateSslCertificate(
    serverId: string,
    domains: string[],
    configName: string,
    step: 'init' | 'finalize-dns' = 'init',
    liveSessionId?: string,
    accountId?: string
) {
    try {
        const server = await getServerForRunner(serverId, accountId);
        if (!server) {
            return { success: false, error: 'Server not found' };
        }

        if (!server.username) {
            return {
                success: false,
                error: 'Server credentials not configured'
            };
        }

        const certName = assertSafeCertificateName(configName);
        const sslDir = SSL_CERTIFICATES_DIR;
        const keyPath = `${sslDir}/${certName}.key`;
        const certPath = `${sslDir}/${certName}.pem`;

        // Prepare domain flags
        const domainList = Array.isArray(domains) ? domains : [domains];
        const safeDomains = normalizeWildcardDomains(domainList);

        if (safeDomains.length === 0) {
            return { success: false, error: 'No domains provided for certificate generation' };
        }

        const primaryDomain = safeDomains[0];
        const domainFlags = safeDomains.map(d => `-d ${d}`).join(' ');
        const isWildcard = safeDomains.some(d => d.includes('*'));

        // ==========================================
        //  HTTP VALIDATION (Standard)
        // ==========================================
        if (!isWildcard) {
            // Use --standalone to avoid dependency on existing (potentially broken) Nginx config
            // 1. Ensure SSL directory exists
            // 2. Ensure firewall allows HTTP/HTTPS
            // 3. Install certbot
            // 4. Stop Nginx to free port 80
            // 5. Generate certificate via --standalone
            // 6. Copy files
            // 7. Restart Nginx
            // 8. Cleanup locks
            const command = `
                # Cleanup potential locks
                sudo rm -f /var/lib/letsencrypt/.certbot.lock
                sudo rm -f /var/log/letsencrypt/.certbot.lock
                
                sudo mkdir -p ${sslDir} && \
                sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && \
                sudo apt-get update && sudo apt-get install -y certbot && \
                
                # Stop Nginx to allow standalone certbot to bind to port 80
                sudo systemctl stop nginx
                
                # Run Certbot (capture exit code to ensure we restart nginx regardless)
                sudo certbot certonly --standalone ${domainFlags} --cert-name ${configName} --non-interactive --agree-tos -m encryption.public@neupgroup.com --force-renewal
                CERTBOT_EXIT=$?
                
                if [ $CERTBOT_EXIT -eq 0 ]; then
                    sudo mkdir -p ${sslDir} && \
                    sudo cp -L /etc/letsencrypt/live/${configName}/privkey.pem ${keyPath} && \
                    sudo cp -L /etc/letsencrypt/live/${configName}/fullchain.pem ${certPath} && \
                    sudo chmod 600 ${keyPath} && \
                    sudo chmod 644 ${certPath}
                fi
                
                # Restart Nginx
                sudo systemctl start nginx || true
                
                exit $CERTBOT_EXIT
            `;

            const result = await executeCommand(
                serverId,
                command,
                `SSL Generation (Standalone): ${configName}`,
                command,
                `webservices:cert:generate`,
                accountId
            );

            if (result.error) {
                return {
                    success: false,
                    error: `Certificate generation failed: ${result.error}`
                };
            }

            return {
                success: true,
                message: `Certificate for ${safeDomains.join(', ')} generated and saved as ${certName}.key/pem`,
                output: result.output || ''
            };
        }

        // ==========================================
        //  DNS VALIDATION (Wildcard)
        // ==========================================
        const sessionKey = (liveSessionId?.trim() || configName).replace(/[^a-zA-Z0-9_-]/g, '-');
        const hookScriptPath = `/tmp/neup-cert-hook-${sessionKey}.sh`;
        const challengeFilePath = `/tmp/cert_challenge_${sessionKey}`;
        const signalFilePath = `/tmp/cert_signal_${sessionKey}`;
        const logFilePath = `/tmp/certbot_${sessionKey}.log`;
        const pidFilePath = `/tmp/certbot_${sessionKey}.pid`;

        if (step === 'init') {
            // Cleanup previous runs and locks
            const cleanupCmd = `
                sudo rm -f ${challengeFilePath} ${signalFilePath} ${logFilePath} ${pidFilePath};
                # Cleanup potential Certbot locks
                sudo rm -f /var/lib/letsencrypt/.certbot.lock
                sudo rm -f /var/log/letsencrypt/.certbot.lock
                # Kill any existing certbot process for this config if plausible (risky generic kill, better to rely on pid file if exists)
                if [ -f ${pidFilePath} ]; then
                   sudo kill -9 $(cat ${pidFilePath}) || true
                fi
                # Also try to kill any certbot process to be safe if generic lock cleanup isn't enough
                sudo killall certbot || true
            `;

            // Create Hook Script
            // This script writes the validation token and waits for a signal file
            const createHookCmd = `
cat <<'EOF' > ${hookScriptPath}
#!/bin/bash
# Write validation to file
echo "$CERTBOT_VALIDATION" > ${challengeFilePath}
chmod 644 ${challengeFilePath}

# Wait for signal file (max 10 minutes)
COUNTER=0
while [ ! -f ${signalFilePath} ]; do
  if [ $COUNTER -gt 600 ]; then
    exit 1
  fi
  sleep 1
  let COUNTER=COUNTER+1
done

# Cleanup signal and proceed
rm -f ${signalFilePath}
EOF
chmod +x ${hookScriptPath}
`;

            // Start Certbot in Background
            // We use --manual --auth-hook
            const startCertbotCmd = `
                ${cleanupCmd}
                ${createHookCmd}
                sudo mkdir -p ${sslDir} && \
                sudo apt-get update && sudo apt-get install -y certbot && \
                nohup sudo certbot certonly --manual --preferred-challenges dns ${domainFlags} --cert-name ${configName} --manual-auth-hook ${hookScriptPath} --non-interactive --agree-tos -m encryption.public@neupgroup.com --force-renewal > ${logFilePath} 2>&1 & echo $! > ${pidFilePath}
            `;

            // Init step is background task, we don't need to log everything to history yet as it returns immediately.
            // But we can logging "Init SSL" for transparency.
            await executeCommand(
                serverId,
                startCertbotCmd,
                `Init SSL Wildcard: ${configName}`,
                startCertbotCmd,
                `webservices:cert:generate`,
                accountId
            );

            // Poll for Challenge File (up to 30 seconds)
            let attempts = 0;
            let challengeToken = '';

            while (attempts < 15) {
                // Wait 2 seconds
                await new Promise(resolve => setTimeout(resolve, 2000));

                const checkCmd = `if [ -f ${challengeFilePath} ]; then cat ${challengeFilePath}; fi`;
                const checkResult = await executeQuickCommand(serverId, checkCmd, accountId);

                if (checkResult.output && checkResult.output.trim()) {
                    challengeToken = checkResult.output.trim();
                    break;
                }
                attempts++;
            }

            if (!challengeToken) {
                // Read log to see why it failed
                const logResult = await executeQuickCommand(serverId, `cat ${logFilePath}`, accountId);
                return {
                    success: false,
                    error: `Timed out waiting for DNS challenge generation. Certbot log: ${(logResult.output || '').slice(-500)}`
                };
            }

            if (liveSessionId) {
                await initLiveSession(liveSessionId, serverId);
                await setAcmeDnsSession(liveSessionId, {
                    kind: 'acme-dns',
                    serverId,
                    configName,
                    domains: safeDomains,
                    dnsRecord: `_acme-challenge.${primaryDomain.replace('*.', '')}`,
                    challenge: challengeToken,
                    challengeFilePath,
                    signalFilePath,
                    logFilePath,
                    pidFilePath,
                    status: 'ready-to-verify',
                    message: 'DNS challenge generated. Add the TXT record, then verify.',
                    updatedAt: new Date().toISOString(),
                });
            }

            // Return action required
            return {
                success: true,
                actionRequired: 'dns-verification',
                challenge: challengeToken,
                dnsRecord: `_acme-challenge.${primaryDomain.replace('*.', '')}`,
                message: 'Please add the TXT record to your DNS provider.',
                sessionId: liveSessionId || null,
            };

        } else if (step === 'finalize-dns') {
            if (liveSessionId) {
                await initLiveSession(liveSessionId, serverId);
                const existingState = await getAcmeDnsSession(liveSessionId);
                await setAcmeDnsSession(liveSessionId, {
                    kind: 'acme-dns',
                    serverId,
                    configName,
                    domains: safeDomains,
                    dnsRecord: `_acme-challenge.${primaryDomain.replace('*.', '')}`,
                    challenge: existingState?.challenge || '',
                    challengeFilePath,
                    signalFilePath,
                    logFilePath,
                    pidFilePath,
                    status: 'verifying',
                    message: 'Verification requested. Waiting for Certbot to complete.',
                    updatedAt: new Date().toISOString(),
                });
            }

            // Signal Certbot to continue
            const signalCmd = `touch ${signalFilePath}`;
            await executeQuickCommand(serverId, signalCmd, accountId);

            // Wait for process to finish (poll PID file)
            // It might take time for Let's Encrypt to verify
            let attempts = 0;
            let finished = false;

            while (attempts < 45) { // Wait up to 90 seconds
                await new Promise(resolve => setTimeout(resolve, 2000));

                // Check if PID is still running
                const checkPidCmd = `if [ -f ${pidFilePath} ] && ps -p $(cat ${pidFilePath}) > /dev/null; then echo "running"; else echo "stopped"; fi`;
                const checkResult = await executeQuickCommand(serverId, checkPidCmd, accountId);

                if (checkResult.output && checkResult.output.includes('stopped')) {
                    finished = true;
                    break;
                }
                attempts++;
            }

            // Check Result
            const copyAndCheckCmd = `
                if [ -f /etc/letsencrypt/live/${configName}/fullchain.pem ]; then
                   sudo mkdir -p ${sslDir} && \
                   sudo cp -L /etc/letsencrypt/live/${configName}/privkey.pem ${keyPath} && \
                   sudo cp -L /etc/letsencrypt/live/${configName}/fullchain.pem ${certPath} && \
                   sudo chmod 600 ${keyPath} && \
                   sudo chmod 644 ${certPath} && \
                   echo "SUCCESS"
                else
                   echo "FAILURE"
                fi
            `;

            // This is the important step to see in history!
            const finalResult = await executeCommand(
                serverId,
                copyAndCheckCmd,
                `Finalize SSL Wildcard: ${configName}`,
                copyAndCheckCmd,
                `webservices:cert:generate`,
                accountId
            );

            // Archive the Certbot log to history for debugging/audit
            await executeCommand(serverId, `cat ${logFilePath}`, `SSL Log: ${configName}`, undefined, `webservices:cert:generate`, accountId);

            if (finalResult.output && finalResult.output.includes('SUCCESS')) {
                if (liveSessionId) {
                    const existingState = await getAcmeDnsSession(liveSessionId);
                    if (existingState) {
                        await setAcmeDnsSession(liveSessionId, {
                            ...existingState,
                            status: 'completed',
                            message: 'Wildcard certificate generated successfully.',
                            updatedAt: new Date().toISOString(),
                        });
                    }
                }

                return {
                    success: true,
                    message: `Wildcard certificate generated successfully.`
                };
            } else {
                // Fetch log for immediate error display
                const logResult = await executeQuickCommand(serverId, `cat ${logFilePath}`, accountId);
                // Since executeQuickCommand also returns a result object with output/error
                const logContent = logResult.output || logResult.error || 'No log content available';

                if (liveSessionId) {
                    const existingState = await getAcmeDnsSession(liveSessionId);
                    if (existingState) {
                        await setAcmeDnsSession(liveSessionId, {
                            ...existingState,
                            status: 'failed',
                            message: `Verification failed. ${logContent.slice(-300)}`,
                            updatedAt: new Date().toISOString(),
                        });
                    }
                }

                return {
                    success: false,
                    error: `Verification failed. Certbot log: ${logContent.slice(-1000)}`
                };
            }
        }

        return { success: false, error: 'Invalid step' };

    } catch (error: any) {
        console.error('Error generating SSL certificate:', error);
        return { success: false, error: error.message };
    }
}

export async function getWildcardCertificateSession(sessionId: string) {
    return getAcmeDnsSession(sessionId);
}

export async function verifyWildcardCertificateSession(sessionId: string) {
    const session = await getAcmeDnsSession(sessionId);

    if (!session) {
        return { success: false, error: 'Wildcard certificate session not found.' };
    }

    return generateSslCertificate(
        session.serverId,
        session.domains,
        session.configName,
        'finalize-dns',
        sessionId
    );
}

function shellQuote(value: string) {
    return `'${value.replace(/'/g, `'\"'\"'`)}'`;
}

function assertSafeCertificateName(value: string) {
    const trimmed = value.trim();
    if (!trimmed || trimmed.includes('/') || trimmed.includes('..')) {
        throw new Error('Invalid certificate name.');
    }

    return trimmed.replace(/[^a-zA-Z0-9_.-]/g, '-');
}

export async function startContinuitySslCertificateSession(
    serverId: string,
    domains: string[],
    configName: string
) {
    const safeDomains = Array.isArray(domains)
        ? normalizeWildcardDomains(domains)
        : [];

    if (safeDomains.length === 0) {
        return { success: false, error: 'No domains provided for certificate generation.' };
    }

    if (!safeDomains.some((domain) => domain.includes('*'))) {
        return { success: false, error: 'Continuity certificate sessions are only used for DNS wildcard certificates.' };
    }

    const certName = assertSafeCertificateName(configName);
    const sslDir = SSL_CERTIFICATES_DIR;
    const domainFlags = safeDomains.map((domain) => `-d ${shellQuote(domain)}`).join(' ');
    const quotedCertName = shellQuote(certName);
    const session = await createContinuitySession(serverId);

    const script = [
        'sudo rm -f /var/lib/letsencrypt/.certbot.lock',
        'sudo rm -f /var/log/letsencrypt/.certbot.lock',
        `sudo mkdir -p ${shellQuote(sslDir)}`,
        'sudo apt-get update',
        'sudo apt-get install -y certbot',
        `sudo certbot certonly --manual --preferred-challenges dns --email encryption.public@neupgroup.com --agree-tos --no-eff-email ${domainFlags} --cert-name ${quotedCertName} --force-renewal`,
        'CERTBOT_EXIT=$?',
        'if [ $CERTBOT_EXIT -eq 0 ]; then',
        `  if [ -f ${shellQuote(`/etc/letsencrypt/live/${certName}/fullchain.pem`)} ] && [ -f ${shellQuote(`/etc/letsencrypt/live/${certName}/privkey.pem`)} ]; then`,
        `    sudo cp -L ${shellQuote(`/etc/letsencrypt/live/${certName}/fullchain.pem`)} ${shellQuote(`${sslDir}/${certName}.pem`)}`,
        `    sudo cp -L ${shellQuote(`/etc/letsencrypt/live/${certName}/privkey.pem`)} ${shellQuote(`${sslDir}/${certName}.key`)}`,
        `    sudo chmod 644 ${shellQuote(`${sslDir}/${certName}.pem`)}`,
        `    sudo chmod 600 ${shellQuote(`${sslDir}/${certName}.key`)}`,
        `    echo "SUCCESS: Certificate issued and saved as ${sslDir}/${certName}.pem and ${sslDir}/${certName}.key"`,
        '  else',
        '    echo "ERROR: Certbot succeeded but the issued certificate files were not found in /etc/letsencrypt/live."',
        '    exit 1',
        '  fi',
        'else',
        '  echo "ERROR: Certbot failed. Review the output above before retrying."',
        'fi',
        'exit $CERTBOT_EXIT',
    ].join('\n');

    const command = `bash -lc ${shellQuote(script)}`;

    await sendContinuityCommand(serverId, session.sessionId, command);

    return {
        success: true,
        sessionId: session.sessionId,
        message: 'Continuity certificate session started.',
    };
}
