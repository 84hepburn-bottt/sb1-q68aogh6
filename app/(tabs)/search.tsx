import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { Search, X, ChevronRight } from 'lucide-react-native';
import { Colors, Typography, Spacing, BorderRadius } from '@/constants/theme';
import { searchCards } from '@/lib/api';
import { useRouter } from 'expo-router';

interface CardResult {
  id: string;
  player_name: string;
  team: string;
  card_year: number;
  card_set: string;
  card_number: string;
  image_url: string;
  card_variants: any[];
  card_prices: any[];
}

export default function SearchScreen() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CardResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const handleSearch = async () => {
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const data = await searchCards(query.trim());
      setResults(data.cards || []);
      setSearched(true);
    } catch (e: any) {
      setError(e.message || 'Soegning fejlede');
    } finally {
      setLoading(false);
    }
  };

  const getLatestPrice = (prices: any[]) => {
    if (!prices || prices.length === 0) return null;
    const sorted = [...prices].sort((a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime());
    return sorted[0];
  };

  const renderCard = ({ item }: { item: CardResult }) => {
    const latestPrice = getLatestPrice(item.card_prices);
    return (
      <TouchableOpacity
        style={styles.cardItem}
        onPress={() => router.push(`/card-detail?card_id=${item.id}`)}>
        <View style={styles.cardImagePlaceholder}>
          <Text style={styles.cardImageText}>
            {item.player_name.split(' ').map(n => n[0]).join('').slice(0, 2)}
          </Text>
        </View>
        <View style={styles.cardInfo}>
          <Text style={styles.cardName}>{item.player_name}</Text>
          <Text style={styles.cardMeta}>
            {item.card_year} {item.card_set} #{item.card_number}
          </Text>
          {item.team ? <Text style={styles.cardTeam}>{item.team}</Text> : null}
          {item.card_variants && item.card_variants.length > 0 && (
            <Text style={styles.variantCount}>
              {item.card_variants.length} variant{item.card_variants.length !== 1 ? 'er' : ''}
            </Text>
          )}
        </View>
        <View style={styles.cardRight}>
          {latestPrice && (
            <Text style={styles.cardPrice}>
              {(latestPrice.price_cents / 100).toFixed(0)} kr
            </Text>
          )}
          <ChevronRight size={20} color={Colors.neutral[500]} />
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Soeg</Text>
        <Text style={styles.subtitle}>Find fodboldkort i databasen</Text>
      </View>

      <View style={styles.searchRow}>
        <View style={styles.searchInputWrap}>
          <Search size={18} color={Colors.neutral[500]} strokeWidth={2} />
          <TextInput
            style={styles.searchInput}
            placeholder="Spiller, saet eller kortnummer..."
            placeholderTextColor={Colors.neutral[500]}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={handleSearch}
            returnKeyType="search"
            autoCapitalize="words"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <X size={16} color={Colors.neutral[400]} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity style={styles.searchBtn} onPress={handleSearch} disabled={loading}>
          {loading ? (
            <ActivityIndicator color={Colors.neutral[0]} size="small" />
          ) : (
            <Text style={styles.searchBtnText}>Soeg</Text>
          )}
        </TouchableOpacity>
      </View>

      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {searched && results.length === 0 && !loading && (
        <View style={styles.emptyState}>
          <Text style={styles.emptyTitle}>Ingen kort fundet</Text>
          <Text style={styles.emptyText}>
            Proev et andet soegeord eller tilfoej kortet fra Priser-fanen
          </Text>
        </View>
      )}

      {!searched && !loading && (
        <View style={styles.emptyState}>
          <Search size={48} color={Colors.neutral[700]} strokeWidth={1.5} />
          <Text style={styles.emptyTitle}>Soeg efter kort</Text>
          <Text style={styles.emptyText}>
            Indtast et spillernavn, saet eller kortnummer for at finde prisdata
          </Text>
        </View>
      )}

      <FlatList
        data={results}
        renderItem={renderCard}
        keyExtractor={item => item.id}
        contentContainerStyle={results.length > 0 ? styles.listContent : undefined}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.neutral[950],
  },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingTop: 60,
    paddingBottom: Spacing.md,
  },
  title: {
    ...Typography.h1,
    color: Colors.neutral[0],
    marginBottom: Spacing.xs,
  },
  subtitle: {
    ...Typography.body,
    color: Colors.neutral[400],
  },
  searchRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.neutral[800],
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.neutral[700],
  },
  searchInput: {
    flex: 1,
    paddingVertical: Spacing.md,
    color: Colors.neutral[0],
    fontSize: 16,
  },
  searchBtn: {
    backgroundColor: Colors.primary[600],
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 52,
  },
  searchBtnText: {
    ...Typography.bodyBold,
    color: Colors.neutral[0],
  },
  errorBox: {
    marginHorizontal: Spacing.lg,
    padding: Spacing.md,
    backgroundColor: 'rgba(239,68,68,0.1)',
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.3)',
  },
  errorText: {
    ...Typography.small,
    color: Colors.error,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
    paddingHorizontal: Spacing.xl,
    gap: Spacing.md,
  },
  emptyTitle: {
    ...Typography.h3,
    color: Colors.neutral[300],
  },
  emptyText: {
    ...Typography.body,
    color: Colors.neutral[500],
    textAlign: 'center',
    maxWidth: 300,
  },
  listContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 120,
  },
  cardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.neutral[800],
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.neutral[700],
  },
  cardImagePlaceholder: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.neutral[700],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  cardImageText: {
    ...Typography.h4,
    color: Colors.primary[400],
  },
  cardInfo: {
    flex: 1,
    gap: 2,
  },
  cardName: {
    ...Typography.bodyBold,
    color: Colors.neutral[0],
  },
  cardMeta: {
    ...Typography.small,
    color: Colors.neutral[400],
  },
  cardTeam: {
    ...Typography.caption,
    color: Colors.neutral[500],
  },
  variantCount: {
    ...Typography.caption,
    color: Colors.accent[400],
    marginTop: 2,
  },
  cardRight: {
    alignItems: 'flex-end',
    gap: Spacing.xs,
  },
  cardPrice: {
    ...Typography.bodyBold,
    color: Colors.primary[400],
  },
});
