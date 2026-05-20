import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { Library, Trash2, ChevronRight, RefreshCw } from 'lucide-react-native';
import { Colors, Typography, Spacing, BorderRadius } from '@/constants/theme';
import { getUserCollection, removeFromCollection, formatPrice } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'expo-router';

interface UserCard {
  id: string;
  card_id: string;
  variant_id: string | null;
  condition: string;
  purchase_price_cents: number | null;
  notes: string;
  cards: {
    id: string;
    player_name: string;
    team: string;
    card_year: number;
    card_set: string;
    card_number: string;
    card_variants: any[];
    card_prices: any[];
  };
}

export default function CollectionScreen() {
  const [cards, setCards] = useState<UserCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    getSession();
  }, []);

  const getSession = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      setUserId(session.user.id);
      loadCollection(session.user.id);
    } else {
      const { data } = await supabase.auth.signUp({
        email: `user_${Date.now()}@cardtracker.app`,
        password: 'temp_password_12345',
      });
      if (data.user) {
        setUserId(data.user.id);
        loadCollection(data.user.id);
      }
      setLoading(false);
    }
  };

  const loadCollection = async (uid: string) => {
    try {
      const data = await getUserCollection(uid);
      setCards(data || []);
    } catch (e) {
      console.error('Kunne ikke indlaese samling', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    if (userId) loadCollection(userId);
  }, [userId]);

  const handleRemove = (id: string) => {
    Alert.alert(
      'Fjern kort',
      'Vil du fjerne dette kort fra din samling?',
      [
        { text: 'Annuller', style: 'cancel' },
        {
          text: 'Fjern',
          style: 'destructive',
          onPress: async () => {
            try {
              await removeFromCollection(id);
              setCards(prev => prev.filter(c => c.id !== id));
            } catch (e) {
              console.error('Kunne ikke fjerne', e);
            }
          },
        },
      ]
    );
  };

  const getLatestPrice = (prices: any[]) => {
    if (!prices || prices.length === 0) return null;
    const sorted = [...prices].sort((a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime());
    return sorted[0];
  };

  const getTotalValue = () => {
    return cards.reduce((sum, c) => {
      const latest = getLatestPrice(c.cards?.card_prices);
      return sum + (latest ? latest.price_cents : 0);
    }, 0);
  };

  const renderCard = ({ item }: { item: UserCard }) => {
    const latestPrice = getLatestPrice(item.cards?.card_prices);
    return (
      <TouchableOpacity
        style={styles.cardItem}
        onPress={() => router.push(`/card-detail?card_id=${item.cards.id}`)}>
        <View style={styles.cardImagePlaceholder}>
          <Text style={styles.cardImageText}>
            {item.cards.player_name.split(' ').map((n: string) => n[0]).join('').slice(0, 2)}
          </Text>
        </View>
        <View style={styles.cardInfo}>
          <Text style={styles.cardName}>{item.cards.player_name}</Text>
          <Text style={styles.cardMeta}>
            {item.cards.card_year} {item.cards.card_set} #{item.cards.card_number}
          </Text>
          <View style={styles.cardTags}>
            <View style={styles.tag}>
              <Text style={styles.tagText}>{item.condition}</Text>
            </View>
            {item.purchase_price_cents && (
              <View style={[styles.tag, styles.tagBought]}>
                <Text style={styles.tagBoughtText}>
                  Kbt {formatPrice(item.purchase_price_cents)}
                </Text>
              </View>
            )}
          </View>
        </View>
        <View style={styles.cardRight}>
          {latestPrice && (
            <Text style={styles.cardPrice}>
              {formatPrice(latestPrice.price_cents)}
            </Text>
          )}
          <View style={styles.cardActions}>
            <TouchableOpacity
              style={styles.removeBtn}
              onPress={() => handleRemove(item.id)}>
              <Trash2 size={16} color={Colors.error} />
            </TouchableOpacity>
            <ChevronRight size={20} color={Colors.neutral[500]} />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Min samling</Text>
        <Text style={styles.subtitle}>Track din portefoelje af fodboldkort</Text>
      </View>

      {cards.length > 0 && (
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{cards.length}</Text>
            <Text style={styles.statLabel}>Kort</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{formatPrice(getTotalValue())}</Text>
            <Text style={styles.statLabel}>Total vaerdi</Text>
          </View>
          <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh}>
            <RefreshCw size={18} color={Colors.primary[400]} strokeWidth={2} />
          </TouchableOpacity>
        </View>
      )}

      {loading ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>Indlaeser samling...</Text>
        </View>
      ) : cards.length === 0 ? (
        <View style={styles.emptyState}>
          <Library size={48} color={Colors.neutral[700]} strokeWidth={1.5} />
          <Text style={styles.emptyTitle}>Ingen kort endnu</Text>
          <Text style={styles.emptyText}>
            Scan eller soeg efter kort for at tilfoeje dem til din samling
          </Text>
        </View>
      ) : (
        <FlatList
          data={cards}
          renderItem={renderCard}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary[400]} />
          }
          showsVerticalScrollIndicator={false}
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
  statsRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    marginBottom: Spacing.lg,
    alignItems: 'center',
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.neutral[800],
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.neutral[700],
  },
  statValue: {
    ...Typography.h3,
    color: Colors.primary[400],
  },
  statLabel: {
    ...Typography.caption,
    color: Colors.neutral[500],
    marginTop: 2,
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
  cardTags: {
    flexDirection: 'row',
    gap: Spacing.xs,
    marginTop: 4,
  },
  tag: {
    backgroundColor: Colors.neutral[700],
    borderRadius: BorderRadius.sm,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  tagText: {
    ...Typography.caption,
    color: Colors.neutral[300],
    textTransform: 'uppercase',
  },
  tagBought: {
    backgroundColor: 'rgba(34,197,94,0.15)',
  },
  tagBoughtText: {
    ...Typography.caption,
    color: Colors.success,
  },
  cardRight: {
    alignItems: 'flex-end',
    gap: Spacing.xs,
  },
  cardPrice: {
    ...Typography.bodyBold,
    color: Colors.primary[400],
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  removeBtn: {
    padding: Spacing.xs,
  },
});
