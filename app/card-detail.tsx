import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { X, Tag, Layers, DollarSign, RefreshCw, Plus } from 'lucide-react-native';
import { Colors, Typography, Spacing, BorderRadius } from '@/constants/theme';
import { getLivePrices, fetchPrices, addToCollection, formatPrice } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { useLocalSearchParams, useRouter } from 'expo-router';

interface CardData {
  id: string;
  player_name: string;
  team: string;
  card_year: number;
  card_set: string;
  card_number: string;
  image_url: string;
}

interface VariantData {
  id: string;
  card_id: string;
  variant_name: string;
  variant_type: string;
  print_run: number | null;
  is_numbered: boolean;
}

interface PriceData {
  id: string;
  card_id: string;
  variant_id: string | null;
  source: string;
  price_cents: number;
  listing_url: string;
  sale_type: string;
  recorded_at: string;
}

export default function CardDetailScreen() {
  const { card_id } = useLocalSearchParams<{ card_id: string }>();
  const [card, setCard] = useState<CardData | null>(null);
  const [variants, setVariants] = useState<VariantData[]>([]);
  const [prices, setPrices] = useState<PriceData[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedVariant, setSelectedVariant] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (card_id) loadCard();
  }, [card_id]);

  const loadCard = async () => {
    try {
      const data = await getLivePrices(card_id!, selectedVariant || undefined);
      setCard(data.card);
      setVariants(data.variants || []);
      setPrices(data.prices || []);
    } catch (e) {
      console.error('Kunne ikke indlaese kort', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const refreshPrices = async () => {
    if (!card) return;
    setRefreshing(true);
    try {
      const data = await fetchPrices({
        player_name: card.player_name,
        card_year: card.card_year,
        card_set: card.card_set,
        card_number: card.card_number,
      });
      setPrices(data.prices || []);
      if (data.variants) setVariants(data.variants);
    } catch (e) {
      console.error('Kunne ikke opdatere priser', e);
    } finally {
      setRefreshing(false);
    }
  };

  const handleAddToCollection = async () => {
    setAdding(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      let userId = session?.user?.id;
      if (!userId) {
        const { data } = await supabase.auth.signUp({
          email: `user_${Date.now()}@cardtracker.app`,
          password: 'temp_password_12345',
        });
        userId = data.user?.id;
      }
      if (userId && card) {
        await addToCollection({
          user_id: userId,
          card_id: card.id,
          variant_id: selectedVariant || undefined,
        });
      }
    } catch (e) {
      console.error('Kunne ikke tilfoeje', e);
    } finally {
      setAdding(false);
    }
  };

  const getCardLadderPrices = () => prices.filter(p => p.source === 'cardladder');
  const get130PointPrices = () => prices.filter(p => p.source === '130point');
  const getEbaySoldPrices = () => prices.filter(p => p.source === 'ebay_sold');

  const getLowestPrice = (sourcePrices: PriceData[]) => {
    const valid = sourcePrices.filter(p => p.price_cents > 0);
    if (valid.length === 0) return null;
    return Math.min(...valid.map(p => p.price_cents));
  };

  const getAveragePrice = (sourcePrices: PriceData[]) => {
    const valid = sourcePrices.filter(p => p.price_cents > 0);
    if (valid.length === 0) return null;
    return Math.round(valid.reduce((sum, p) => sum + p.price_cents, 0) / valid.length);
  };

  const getHighestPrice = (sourcePrices: PriceData[]) => {
    const valid = sourcePrices.filter(p => p.price_cents > 0);
    if (valid.length === 0) return null;
    return Math.max(...valid.map(p => p.price_cents));
  };

  const filteredPrices = selectedVariant
    ? prices.filter(p => p.variant_id === selectedVariant || !p.variant_id)
    : prices;

  const cardladderPrices = getCardLadderPrices();
  const point130Prices = get130PointPrices();
  const ebaySoldPrices = getEbaySoldPrices();

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary[400]} />
        <Text style={styles.loadingText}>Indlaeser kortdetaljer...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.navBar}>
        <TouchableOpacity style={styles.closeBtn} onPress={() => router.back()}>
          <X size={24} color={Colors.neutral[0]} />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Kortdetaljer</Text>
        <TouchableOpacity style={styles.addBtn} onPress={handleAddToCollection} disabled={adding}>
          {adding ? (
            <ActivityIndicator size="small" color={Colors.primary[400]} />
          ) : (
            <Plus size={24} color={Colors.primary[400]} />
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refreshPrices} tintColor={Colors.primary[400]} />
        }
        showsVerticalScrollIndicator={false}>
        {card && (
          <View style={styles.cardHeader}>
            <View style={styles.cardImageLarge}>
              <Text style={styles.cardImageLargeText}>
                {card.player_name.split(' ').map(n => n[0]).join('').slice(0, 2)}
              </Text>
            </View>
            <View style={styles.cardHeaderInfo}>
              <Text style={styles.cardPlayerName}>{card.player_name}</Text>
              <Text style={styles.cardMeta}>
                {card.card_year} {card.card_set} #{card.card_number}
              </Text>
              {card.team ? <Text style={styles.cardTeam}>{card.team}</Text> : null}
            </View>
            <TouchableOpacity style={styles.refreshPriceBtn} onPress={refreshPrices}>
              <RefreshCw size={16} color={Colors.primary[400]} strokeWidth={2} />
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <DollarSign size={18} color={Colors.primary[400]} strokeWidth={2} />
            <Text style={styles.sectionTitle}>Prissammenligning</Text>
          </View>

          <View style={styles.priceGrid}>
            <View style={styles.priceSourceCard}>
              <Text style={styles.priceSourceLabel}>CardLadder</Text>
              <Text style={styles.priceMainValue}>
                {formatPrice(getLowestPrice(cardladderPrices))}
              </Text>
              <Text style={styles.priceSubLabel}>Lavest</Text>
              <View style={styles.priceStats}>
                <View style={styles.priceStat}>
                  <Text style={styles.priceStatLabel}>Gns.</Text>
                  <Text style={styles.priceStatValue}>{formatPrice(getAveragePrice(cardladderPrices))}</Text>
                </View>
                <View style={styles.priceStat}>
                  <Text style={styles.priceStatLabel}>Hoest</Text>
                  <Text style={styles.priceStatValue}>{formatPrice(getHighestPrice(cardladderPrices))}</Text>
                </View>
              </View>
            </View>

            <View style={styles.priceSourceCard}>
              <Text style={styles.priceSourceLabel}>130point</Text>
              <Text style={styles.priceMainValue}>
                {formatPrice(getLowestPrice(point130Prices))}
              </Text>
              <Text style={styles.priceSubLabel}>Lavest</Text>
              <View style={styles.priceStats}>
                <View style={styles.priceStat}>
                  <Text style={styles.priceStatLabel}>Gns.</Text>
                  <Text style={styles.priceStatValue}>{formatPrice(getAveragePrice(point130Prices))}</Text>
                </View>
                <View style={styles.priceStat}>
                  <Text style={styles.priceStatLabel}>Hoest</Text>
                  <Text style={styles.priceStatValue}>{formatPrice(getHighestPrice(point130Prices))}</Text>
                </View>
              </View>
            </View>

            <View style={styles.priceSourceCard}>
              <Text style={styles.priceSourceLabel}>eBay Solgt</Text>
              <Text style={styles.priceMainValue}>
                {formatPrice(getLowestPrice(ebaySoldPrices))}
              </Text>
              <Text style={styles.priceSubLabel}>Lavest</Text>
              <View style={styles.priceStats}>
                <View style={styles.priceStat}>
                  <Text style={styles.priceStatLabel}>Gns.</Text>
                  <Text style={styles.priceStatValue}>{formatPrice(getAveragePrice(ebaySoldPrices))}</Text>
                </View>
                <View style={styles.priceStat}>
                  <Text style={styles.priceStatLabel}>Hoest</Text>
                  <Text style={styles.priceStatValue}>{formatPrice(getHighestPrice(ebaySoldPrices))}</Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        {variants.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Layers size={18} color={Colors.accent[400]} strokeWidth={2} />
              <Text style={styles.sectionTitle}>Paralleller & Varianter</Text>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.variantScroll}>
              <TouchableOpacity
                style={[styles.variantChip, !selectedVariant && styles.variantChipActive]}
                onPress={() => setSelectedVariant(null)}>
                <Text style={[styles.variantChipText, !selectedVariant && styles.variantChipTextActive]}>
                  Basis
                </Text>
              </TouchableOpacity>
              {variants.map(v => (
                <TouchableOpacity
                  key={v.id}
                  style={[styles.variantChip, selectedVariant === v.id && styles.variantChipActive]}
                  onPress={() => setSelectedVariant(v.id)}>
                  <Text style={[styles.variantChipText, selectedVariant === v.id && styles.variantChipTextActive]}>
                    {v.variant_name}
                  </Text>
                  {v.is_numbered && v.print_run && (
                    <Text style={styles.variantPrint}>/{v.print_run}</Text>
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Tag size={18} color={Colors.neutral[400]} strokeWidth={2} />
            <Text style={styles.sectionTitle}>Seneste solgte priser</Text>
          </View>

          {filteredPrices.length === 0 ? (
            <View style={styles.noPrices}>
              <Text style={styles.noPricesText}>Ingen prisdata endnu. Traek ned for at opdatere.</Text>
            </View>
          ) : (
            filteredPrices
              .sort((a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime())
              .slice(0, 20)
              .map(price => (
                <View key={price.id} style={styles.priceRow}>
                  <View style={styles.priceRowLeft}>
                    <View style={[
                      styles.sourceBadge,
                      price.source === 'cardladder' ? styles.sourceCardLadder :
                      price.source === '130point' ? styles.source130 :
                      styles.sourceEbaySold,
                    ]}>
                      <Text style={styles.sourceBadgeText}>
                        {price.source === 'cardladder' ? 'CL' : price.source === '130point' ? '130pt' : 'eBay'}
                      </Text>
                    </View>
                    <View style={styles.priceRowInfo}>
                      <Text style={styles.priceRowType}>
                        {price.sale_type === 'sold' ? 'SOLGT' : price.sale_type.toUpperCase()}
                      </Text>
                      <Text style={styles.priceRowDate}>
                        {new Date(price.recorded_at).toLocaleDateString('da-DK')}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.priceRowValue}>
                    {formatPrice(price.price_cents)}
                  </Text>
                </View>
              ))
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.neutral[950],
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.neutral[950],
    gap: Spacing.md,
  },
  loadingText: {
    ...Typography.body,
    color: Colors.neutral[400],
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 56,
    paddingBottom: Spacing.md,
    paddingHorizontal: Spacing.lg,
    backgroundColor: Colors.neutral[950],
  },
  closeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTitle: {
    ...Typography.h4,
    color: Colors.neutral[0],
  },
  addBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollView: {
    flex: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.lg,
    gap: Spacing.md,
  },
  cardImageLarge: {
    width: 64,
    height: 64,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.neutral[800],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.neutral[700],
  },
  cardImageLargeText: {
    ...Typography.h2,
    color: Colors.primary[400],
  },
  cardHeaderInfo: {
    flex: 1,
    gap: 2,
  },
  cardPlayerName: {
    ...Typography.h2,
    color: Colors.neutral[0],
  },
  cardMeta: {
    ...Typography.body,
    color: Colors.neutral[400],
  },
  cardTeam: {
    ...Typography.small,
    color: Colors.neutral[500],
  },
  refreshPriceBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.neutral[800],
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.neutral[700],
  },
  section: {
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.xl,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    ...Typography.h4,
    color: Colors.neutral[0],
  },
  priceGrid: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  priceSourceCard: {
    flex: 1,
    backgroundColor: Colors.neutral[800],
    borderRadius: BorderRadius.lg,
    padding: Spacing.sm + 2,
    borderWidth: 1,
    borderColor: Colors.neutral[700],
  },
  priceSourceLabel: {
    ...Typography.captionBold,
    color: Colors.neutral[400],
    marginBottom: Spacing.xs,
  },
  priceMainValue: {
    ...Typography.h4,
    color: Colors.primary[400],
    marginBottom: 2,
  },
  priceSubLabel: {
    ...Typography.caption,
    color: Colors.neutral[500],
    marginBottom: Spacing.md,
  },
  priceStats: {
    flexDirection: 'row',
    gap: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.neutral[700],
    paddingTop: Spacing.sm,
  },
  priceStat: {
    gap: 2,
  },
  priceStatLabel: {
    ...Typography.caption,
    color: Colors.neutral[500],
  },
  priceStatValue: {
    ...Typography.smallBold,
    color: Colors.neutral[200],
  },
  variantScroll: {
    marginHorizontal: -Spacing.lg,
    paddingHorizontal: Spacing.lg,
  },
  variantChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.neutral[800],
    borderWidth: 1,
    borderColor: Colors.neutral[700],
    marginRight: Spacing.sm,
  },
  variantChipActive: {
    backgroundColor: Colors.primary[600],
    borderColor: Colors.primary[600],
  },
  variantChipText: {
    ...Typography.small,
    color: Colors.neutral[300],
  },
  variantChipTextActive: {
    color: Colors.neutral[0],
    fontWeight: '600',
  },
  variantPrint: {
    ...Typography.caption,
    color: Colors.accent[400],
  },
  noPrices: {
    padding: Spacing.xl,
    alignItems: 'center',
  },
  noPricesText: {
    ...Typography.body,
    color: Colors.neutral[500],
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.neutral[800],
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.neutral[700],
  },
  priceRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  sourceBadge: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: BorderRadius.sm,
  },
  sourceCardLadder: {
    backgroundColor: 'rgba(34,197,94,0.2)',
  },
  source130: {
    backgroundColor: 'rgba(249,115,22,0.2)',
  },
  sourceEbaySold: {
    backgroundColor: 'rgba(59,130,246,0.2)',
  },
  sourceBadgeText: {
    ...Typography.captionBold,
    color: Colors.neutral[200],
  },
  priceRowInfo: {
    gap: 1,
  },
  priceRowType: {
    ...Typography.captionBold,
    color: Colors.neutral[300],
  },
  priceRowDate: {
    ...Typography.caption,
    color: Colors.neutral[500],
  },
  priceRowValue: {
    ...Typography.bodyBold,
    color: Colors.primary[400],
  },
});
