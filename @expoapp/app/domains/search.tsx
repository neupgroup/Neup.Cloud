import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { searchDomains, type DomainSearchResult } from '@/services/domains';

// Search for domain name suggestions and show their availability.
export default function DomainSearchScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const params = useLocalSearchParams<{ query?: string }>();
  const initialQuery = Array.isArray(params.query) ? params.query[0] : params.query;
  const [query, setQuery] = useState(initialQuery ?? '');
  const [searchedQuery, setSearchedQuery] = useState('');
  const [results, setResults] = useState<DomainSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Run the domain search through the authenticated domain API.
  const runSearch = useCallback(async (value: string) => {
    const normalized = value.trim().toLowerCase();
    if (!session.token || !normalized) return;
    setLoading(true);
    setError('');
    setSearchedQuery(normalized);
    try {
      setResults(await searchDomains(session.token, normalized));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to search domains.');
      setResults([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session.token]);

  // Redirect signed-out users and run a search opened from a query link.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
    if (session.token && initialQuery) void runSearch(initialQuery);
  }, [initialQuery, router, runSearch, session.authenticated, session.loading, session.token]);

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Search domains', headerShown: false }} />
    <View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable><View style={styles.headerCopy}><Text style={styles.eyebrow}>DOMAIN SEARCH</Text><Text style={styles.title}>Find a domain</Text></View></View>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.accent} onRefresh={() => { if (searchedQuery) { setRefreshing(true); void runSearch(searchedQuery); } }} />}>
      <Text style={styles.subtitle}>Search for domain names and compare common extensions.</Text>
      <View style={styles.searchForm}><TextInput accessibilityLabel="Domain name" autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="example.com" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} onSubmitEditing={() => void runSearch(query)} returnKeyType="search" style={styles.input} /><Pressable accessibilityRole="button" disabled={!query.trim() || loading} onPress={() => void runSearch(query)} style={[styles.searchButton, (!query.trim() || loading) && styles.disabledButton]}><Text style={styles.searchButtonText}>{loading ? 'Searching' : 'Search'}</Text></Pressable></View>
      {loading ? <ResultsSkeleton /> : error ? <View style={styles.stateCard}><Text style={styles.stateTitle}>Couldn’t search domains</Text><Text style={styles.stateMessage}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void runSearch(searchedQuery || query)} style={styles.retryButton}><Text style={styles.retryText}>Try again</Text></Pressable></View> : results.length ? <>
        <Text style={styles.resultsHeading}>Suggestions for “{searchedQuery}”</Text>
        {results.map((result) => <SearchResultCard key={result.name} result={result} />)}
      </> : <View style={styles.stateCard}><Text style={styles.stateTitle}>{searchedQuery ? 'No suggestions found' : 'Search for a domain'}</Text><Text style={styles.stateMessage}>{searchedQuery ? 'Try a different name or spelling.' : 'Enter a domain name to see matching extensions.'}</Text></View>}
    </ScrollView>
  </SafeAreaView>;
}

// Render result placeholders while the domain search is running.
function ResultsSkeleton() {
  return <View accessibilityLabel="Searching domains">{[0, 1, 2, 3, 4].map((item) => <View key={item} style={styles.resultSkeleton}><View style={[styles.skeleton, styles.skeletonName]} /><View style={[styles.skeleton, styles.skeletonStatus]} /></View>)}</View>;
}

// Display one suggested domain and its availability state.
function SearchResultCard({ result }: { result: DomainSearchResult }) {
  return <View style={styles.resultCard}>
    <View style={styles.resultCopy}><Text style={styles.resultName}>{result.name}</Text><Text style={styles.resultPrice}>{result.isAvailable ? `$${result.price.toFixed(2)} / year` : 'Unavailable'}</Text></View>
    <View style={[styles.statusPill, result.isAvailable ? styles.availablePill : styles.takenPill]}><Text style={[styles.statusText, result.isAvailable ? styles.availableText : styles.takenText]}>{result.isAvailable ? 'Available' : 'Taken'}</Text></View>
  </View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 12 },
  backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  backText: { color: colors.foreground, fontSize: 31, lineHeight: 34, marginTop: -4 },
  headerCopy: { flex: 1 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: colors.foreground, fontSize: 19, fontWeight: '700', marginTop: 3 },
  content: { padding: spacing.lg, paddingBottom: 34, flexGrow: 1 },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18, marginBottom: 15 },
  searchForm: { minHeight: 50, flexDirection: 'row', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 5, marginBottom: 20 },
  input: { flex: 1, minWidth: 0, color: colors.foreground, fontSize: 12, paddingHorizontal: 10 },
  searchButton: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderRadius: 9, paddingHorizontal: 14 },
  disabledButton: { opacity: 0.55 },
  searchButtonText: { color: colors.background, fontSize: 10, fontWeight: '800' },
  resultsHeading: { color: colors.foreground, fontSize: 13, fontWeight: '700', marginBottom: 10 },
  resultCard: { minHeight: 68, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 13, paddingHorizontal: 13, paddingVertical: 11, marginBottom: 8 },
  resultCopy: { flex: 1, minWidth: 0 },
  resultName: { color: colors.foreground, fontSize: 13, fontWeight: '700' },
  resultPrice: { color: colors.muted, fontSize: 9, marginTop: 5 },
  statusPill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, marginLeft: 8 },
  availablePill: { backgroundColor: '#173a2c' },
  takenPill: { backgroundColor: '#3a2528' },
  statusText: { fontSize: 8, fontWeight: '700' },
  availableText: { color: '#7ce0a8' },
  takenText: { color: '#ff8b8b' },
  resultSkeleton: { minHeight: 68, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 13, paddingHorizontal: 13, marginBottom: 8 },
  skeleton: { backgroundColor: colors.iconSurface, borderRadius: 5, opacity: 0.85 },
  skeletonName: { width: '48%', height: 13 },
  skeletonStatus: { width: 60, height: 21, borderRadius: 8 },
  stateCard: { minHeight: 145, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 20, alignItems: 'center', justifyContent: 'center', gap: 9 },
  stateTitle: { color: colors.foreground, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  stateMessage: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' },
  retryButton: { backgroundColor: colors.iconSurface, borderRadius: 9, paddingHorizontal: 13, paddingVertical: 9, marginTop: 3 },
  retryText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
