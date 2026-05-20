import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { TrendingUp, TrendingDown, RefreshCw } from 'lucide-react-native';
import { Colors, Typography, Spacing, BorderRadius } from '@/constants/theme';
import { getTrending, formatPrice, formatPercentChange } from '@/lib/api';
import { useRouter } from 'expo-router';

interface TrendingCard {
  id: string;
  card_id: string;
  variant_id: string | null;
  rank: number;
  price_change_pct: number;
  current_price_cents: number;
  previous_price_cents: number;
  volume: number;
  cards: {
    id: string;
    player_name: string;
    team: string;
    card_year: number;
    card_set: string;
    card_number: string;
    card_variants: any[];
  };
}

export default function TrendingScreen() {
  const [trending, setTrending] = useState<TrendingCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [timeFilter, setTimeFilter] = useState<'24h' | '7d' | '30d'>('24h');
  const router = useRouter();

  useEffect(() => {
    loadTrending();
  }, []);

  const loadTrending = async () => {
    try {
      const data = await getTrending();
      setTrending(data.trending || []);
    } catch (e) {
      console.error('Kunne ikke indlaese trending', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadTrending();
  }, []);

  const getRankBadgeColor = (rank: number) => {
    if (rank === 1) return Colors.accent[400];
    if (rank === 2) return Colors.neutral[300];
    if (rank === 3) return Colors.accent[700];
    return Colors.neutral[600];
  };

  const renderCard = ({ item }: { item: TrendingCard }) => {
    const isPositive = item.price_change_pct >= 0;
    return (
      <TouchableOpacity
        style={styles.cardItem}
        onPress={() => router.push(`/card-detail?card_id=${item.card_id}`)}>
        <View style={[styles.rankBadge, { backgroundColor: getRankBadgeColor(item.rank) }]}>
          <Text style={styles.rankText}>{item.rank}</Text>
        </View>
        <View style={styles.cardImagePlaceholder}>
          <Text style={styles.cardImageText}>
            {item.cards?.player_name?.split(' ').map((n: string) => n[0]).join('').slice(0, 2) || '??'}
          </Text>
        </View>
        <View style={styles.cardInfo}>
          <Text style={styles.cardName}>{item.cards?.player_name || 'Ukendt'}</Text>
          <Text style={styles.cardMeta}>
            {item.cards?.card_year} {item.cards?.card_set} #{item.cards?.card_number}
          </Text>
          {item.cards?.card_variants && item.cards.card_variants.length > 0 && (
            <Text style={styles.variantInfo}>
              {item.cards.card_variants[0]?.variant_name || `${item.cards.card_variants.length} varianter`}
            </Text>
          )}
        </View>
        <View style={styles.cardRight}>
          <View style={[styles.changeBadge, isPositive ? styles.changePositive : styles.changeNegative]}>
            {isPositive ? (
              <TrendingUp size={12} color={Colors.success} strokeWidth={2.5} />
            ) : (
              <TrendingDown size={12} color={Colors.error} strokeWidth={2.5} />
            )}
            <Text style={[styles.changeText, isPositive ? styles.changePositiveText : styles.changeNegativeText]}>
              {formatPercentChange(item.price_change_pct)}
            </Text>
          </View>
          <Text style={styles.currentPrice}>{formatPrice(item.current_price_cents)}</Text>
          <Text style={styles.volume}>{item.volume} salg</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const ListHeader = () => (
    <View style={styles.listHeader}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>Topscorer</Text>
          <Text style={styles.subtitle}>Stoerste prisstigninger pa fodboldkort</Text>
        </View>
        <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh}>
          <RefreshCw size={18} color={Colors.primary[400]} strokeWidth={2} />
        </TouchableOpacity>
      </View>

      <View style={styles.filterRow}>
        {(['24h', '7d', '30d'] as const).map(f => (
          <TouchableOpacity
            key={f}
            style={[styles.filterBtn, timeFilter === f && styles.filterBtnActive]}
            onPress={() => setTimeFilter(f)}>
            <Text style={[styles.filterText, timeFilter === f && styles.filterTextActive]}>
              {f === '24h' ? '24 timer' : f === '7d' ? '7 dage' : '30 dage'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {trending.length > 0 && (
        <View style={styles.topThree}>
          {trending.slice(0, 3).map((item, idx) => {
            const isPositive = item.price_change_pct >= 0;
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.topCard, idx === 0 && styles.topCardFirst]}
                onPress={() => router.push(`/card-detail?card_id=${item.card_id}`)}>
                <View style={[styles.topRank, { backgroundColor: getRankBadgeColor(item.rank) }]}>
                  <Text style={styles.topRankText}>#{item.rank}</Text>
                </View>
                <View style={styles.topImagePlaceholder}>
                  <Text style={styles.topImageText}>
                    {item.cards?.player_name?.split(' ').map((n: string) => n[0]).join('').slice(0, 2) || '??'}
                  </Text>
                </View>
                <Text style={styles.topName} numberOfLines={1}>{item.cards?.player_name}</Text>
                <Text style={[styles.topChange, isPositive ? styles.changePositiveText : styles.changeNegativeText]}>
                  {formatPercentChange(item.price_change_pct)}
                </Text>
                <Text style={styles.topPrice}>{formatPrice(item.current_price_cents)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      {loading ? (
        <View style={styles.loadingState}>
          <ActivityIndicator size="large" color={Colors.primary[400]} />
          <Text style={styles.loadingText}>Indlaeser trending kort...</Text>
        </View>
      ) : (
        <FlatList
          data={trending.slice(3)}
          renderItem={renderCard}
          keyExtractor={item => item.id}
          ListHeaderComponent={ListHeader}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary[400]} />
          }
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <TrendingUp size={48} color={Colors.neutral[700]} strokeWidth={1.5} />
              <Text style={styles.emptyTitle}>Ingen trending data endnu</Text>
              <Text style={styles.emptyText}>
                Trending data opdateres naar flere kort scannes og prissættes
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.neutral[950],
  },
  loadingState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.md,
  },
  loadingText: {
    ...Typography.body,
    color: Colors.neutral[400],
  },
  listContent: {
    paddingBottom: 120,
  },
  listHeader: {
    paddingHorizontal: Spacing.lg,
    paddingTop: 60,
    paddingBottom: Spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.md,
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
  refreshBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.neutral[800],
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.neutral[700],
  },
  filterRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  filterBtn: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.neutral[800],
    borderWidth: 1,
    borderColor: Colors.neutral[700],
  },
  filterBtnActive: {
    backgroundColor: Colors.primary[600],
    borderColor: Colors.primary[600],
  },
  filterText: {
    ...Typography.small,
    color: Colors.neutral[400],
  },
  filterTextActive: {
    color: Colors.neutral[0],
    fontWeight: '600',
  },
  topThree: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  topCard: {
    flex: 1,
    backgroundColor: Colors.neutral[800],
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.neutral[700],
    gap: 4,
  },
  topCardFirst: {
    borderColor: Colors.accent[400],
    borderWidth: 2,
  },
  topRank: {
    width: 28,
    height: 28,
    borderRadius: BorderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  topRankText: {
    ...Typography.captionBold,
    color: Colors.neutral[900],
  },
  topImagePlaceholder: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.neutral[700],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  topImageText: {
    ...Typography.smallBold,
    color: Colors.primary[400],
  },
  topName: {
    ...Typography.smallBold,
    color: Colors.neutral[0],
    textAlign: 'center',
  },
  topChange: {
    ...Typography.smallBold,
  },
  topPrice: {
    ...Typography.caption,
    color: Colors.neutral[400],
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
    marginHorizontal: Spacing.lg,
  },
  rankBadge: {
    width: 28,
    height: 28,
    borderRadius: BorderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm,
  },
  rankText: {
    ...Typography.captionBold,
    color: Colors.neutral[900],
  },
  cardImagePlaceholder: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.neutral[700],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  cardImageText: {
    ...Typography.smallBold,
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
  variantInfo: {
    ...Typography.caption,
    color: Colors.accent[400],
    marginTop: 2,
  },
  cardRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  changeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  changePositive: {
    backgroundColor: 'rgba(34,197,94,0.15)',
  },
  changeNegative: {
    backgroundColor: 'rgba(239,68,68,0.15)',
  },
  changeText: {
    ...Typography.captionBold,
  },
  changePositiveText: {
    color: Colors.success,
  },
  changeNegativeText: {
    color: Colors.error,
  },
  currentPrice: {
    ...Typography.smallBold,
    color: Colors.neutral[0],
  },
  volume: {
    ...Typography.caption,
    color: Colors.neutral[500],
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
});
