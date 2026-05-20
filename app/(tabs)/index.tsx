import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Search, Camera, X, ChevronRight, Tag } from 'lucide-react-native';
import { Colors, Typography, Spacing, BorderRadius } from '@/constants/theme';
import { fetchPrices, formatPrice } from '@/lib/api';
import { useRouter } from 'expo-router';
import { CameraView, CameraType, useCameraPermissions } from 'expo-camera';
import { FlipHorizontal2 } from 'lucide-react-native';

type ViewMode = 'search' | 'camera';

interface CompResult {
  price: number;
  url: string;
  title: string;
  date: string;
  source: string;
}

interface PriceResult {
  card: any;
  variants: any[];
  prices: any[];
  cardladder_results: CompResult[];
  '130point_results': CompResult[];
  ebay_sold_results: CompResult[];
}

export default function DashboardScreen() {
  const [mode, setMode] = useState<ViewMode>('search');
  const [facing, setFacing] = useState<CameraType>('back');
  const [permission, requestPermission] = useCameraPermissions();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PriceResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playerName, setPlayerName] = useState('');
  const [cardYear, setCardYear] = useState('');
  const [cardSet, setCardSet] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'cardladder' | '130point' | 'ebay_sold'>('all');
  const router = useRouter();

  const handleSearch = async () => {
    if (!playerName.trim()) {
      setError('Indtast et spillernavn');
      return;
    }
    setError(null);
    setLoading(true);
    setResult(null);
    try {
      const data = await fetchPrices({
        player_name: playerName.trim(),
        card_year: cardYear ? parseInt(cardYear) : undefined,
        card_set: cardSet.trim() || undefined,
        card_number: cardNumber.trim() || undefined,
      });
      setResult(data);
    } catch (e: any) {
      setError(e.message || 'Kunne ikke hente priser');
    } finally {
      setLoading(false);
    }
  };

  const getAllComps = (): CompResult[] => {
    if (!result) return [];
    const all: CompResult[] = [
      ...(result.cardladder_results || []).map(r => ({ ...r, source: 'cardladder' })),
      ...(result['130point_results'] || []).map(r => ({ ...r, source: '130point' })),
      ...(result.ebay_sold_results || []).map(r => ({ ...r, source: 'ebay_sold' })),
    ];
    if (activeFilter !== 'all') {
      return all.filter(r => r.source === activeFilter);
    }
    return all.sort((a, b) => a.price - b.price);
  };

  const getSourceLabel = (source: string) => {
    if (source === 'cardladder') return 'CardLadder';
    if (source === '130point') return '130point';
    return 'eBay Solgt';
  };

  const getSourceColor = (source: string) => {
    if (source === 'cardladder') return Colors.success;
    if (source === '130point') return Colors.accent[400];
    return Colors.info;
  };

  const getStats = () => {
    const comps = getAllComps();
    if (comps.length === 0) return null;
    const prices = comps.filter(c => c.price > 0).map(c => c.price);
    if (prices.length === 0) return null;
    const low = Math.min(...prices);
    const high = Math.max(...prices);
    const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
    return { low, high, avg: Math.round(avg * 100) / 100, count: comps.length };
  };

  if (mode === 'camera') {
    if (!permission) return <View style={styles.container} />;
    if (!permission.granted) {
      return (
        <View style={styles.permissionContainer}>
          <Camera size={64} color={Colors.primary[400]} strokeWidth={1.5} />
          <Text style={styles.permissionTitle}>Kameradgang</Text>
          <Text style={styles.permissionText}>Giv adgang til kameraet for at scanne dine fodboldkort</Text>
          <TouchableOpacity style={styles.permissionButton} onPress={requestPermission}>
            <Text style={styles.permissionButtonText}>Aktiver kamera</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setMode('search')}>
            <Text style={styles.manualLink}>Soeg manuelt i stedet</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <View style={styles.cameraContainer}>
        <CameraView style={styles.camera} facing={facing}>
          <View style={styles.cameraOverlay}>
            <View style={styles.cameraHeader}>
              <TouchableOpacity style={styles.cameraBtn} onPress={() => setMode('search')}>
                <X size={24} color={Colors.neutral[0]} />
              </TouchableOpacity>
              <Text style={styles.cameraTitle}>Scan kort</Text>
              <TouchableOpacity style={styles.cameraBtn} onPress={() => setFacing(f => (f === 'back' ? 'front' : 'back'))}>
                <FlipHorizontal2 size={24} color={Colors.neutral[0]} />
              </TouchableOpacity>
            </View>
            <View style={styles.scanFrame}>
              <View style={[styles.corner, styles.topLeft]} />
              <View style={[styles.corner, styles.topRight]} />
              <View style={[styles.corner, styles.bottomLeft]} />
              <View style={[styles.corner, styles.bottomRight]} />
            </View>
            <View style={styles.cameraFooter}>
              <Text style={styles.cameraHint}>Placer kortet i rammen</Text>
              <TouchableOpacity style={styles.manualSwitchBtn} onPress={() => setMode('search')}>
                <Text style={styles.manualSwitchText}>Soeg manuelt i stedet</Text>
              </TouchableOpacity>
            </View>
          </View>
        </CameraView>
      </View>
    );
  }

  const stats = getStats();
  const comps = getAllComps();

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Kortpriser</Text>
        <Text style={styles.subtitle}>Find solgte priser pa CardLadder, 130point & eBay</Text>
      </View>

      <View style={styles.searchBar}>
        <View style={styles.searchInputWrap}>
          <Search size={18} color={Colors.neutral[500]} strokeWidth={2} />
          <TextInput
            style={styles.searchInput}
            placeholder="Spillernavn..."
            placeholderTextColor={Colors.neutral[500]}
            value={playerName}
            onChangeText={setPlayerName}
            onSubmitEditing={handleSearch}
            returnKeyType="search"
            autoCapitalize="words"
          />
          {playerName.length > 0 && (
            <TouchableOpacity onPress={() => setPlayerName('')}>
              <X size={16} color={Colors.neutral[400]} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity style={styles.cameraBtnSmall} onPress={() => setMode('camera')}>
          <Camera size={20} color={Colors.primary[400]} strokeWidth={2} />
        </TouchableOpacity>
      </View>

      <View style={styles.filterRow}>
        <View style={[styles.inputSmall, { flex: 1 }]}>
          <TextInput
            style={styles.inputSmallText}
            placeholder="Aar"
            placeholderTextColor={Colors.neutral[500]}
            value={cardYear}
            onChangeText={setCardYear}
            keyboardType="number-pad"
            maxLength={4}
          />
        </View>
        <View style={[styles.inputSmall, { flex: 2 }]}>
          <TextInput
            style={styles.inputSmallText}
            placeholder="Saet (f.eks. Topps Chrome)"
            placeholderTextColor={Colors.neutral[500]}
            value={cardSet}
            onChangeText={setCardSet}
            autoCapitalize="words"
          />
        </View>
        <View style={[styles.inputSmall, { flex: 1 }]}>
          <TextInput
            style={styles.inputSmallText}
            placeholder="Kort #"
            placeholderTextColor={Colors.neutral[500]}
            value={cardNumber}
            onChangeText={setCardNumber}
          />
        </View>
        <TouchableOpacity
          style={[styles.goBtn, loading && styles.goBtnDisabled]}
          onPress={handleSearch}
          disabled={loading}>
          {loading ? (
            <ActivityIndicator color={Colors.neutral[0]} size="small" />
          ) : (
            <Text style={styles.goBtnText}>Soeg</Text>
          )}
        </TouchableOpacity>
      </View>

      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {loading && (
        <View style={styles.loadingState}>
          <ActivityIndicator size="large" color={Colors.primary[400]} />
          <Text style={styles.loadingText}>Soeger pa CardLadder, 130point & eBay...</Text>
        </View>
      )}

      {!loading && result && (
        <FlatList
          data={comps}
          keyExtractor={(item, i) => `${item.source}-${i}`}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={() => (
            <View style={styles.resultsHeader}>
              {result.card && (
                <TouchableOpacity
                  style={styles.cardSummary}
                  onPress={() => router.push(`/card-detail?card_id=${result.card.id}`)}>
                  <View style={styles.cardAvatar}>
                    <Text style={styles.cardAvatarText}>
                      {result.card.player_name.split(' ').map((n: string) => n[0]).join('').slice(0, 2)}
                    </Text>
                  </View>
                  <View style={styles.cardSummaryInfo}>
                    <Text style={styles.cardSummaryName}>{result.card.player_name}</Text>
                    <Text style={styles.cardSummaryMeta}>
                      {result.card.card_year} {result.card.card_set} #{result.card.card_number}
                    </Text>
                  </View>
                  <ChevronRight size={20} color={Colors.neutral[400]} />
                </TouchableOpacity>
              )}

              {stats && (
                <View style={styles.statsRow}>
                  <View style={styles.statItem}>
                    <Text style={styles.statValue}>{formatPrice(Math.round(stats.low * 100))}</Text>
                    <Text style={styles.statLabel}>Lavest</Text>
                  </View>
                  <View style={styles.statDivider} />
                  <View style={styles.statItem}>
                    <Text style={styles.statValue}>{formatPrice(Math.round(stats.avg * 100))}</Text>
                    <Text style={styles.statLabel}>Gns.</Text>
                  </View>
                  <View style={styles.statDivider} />
                  <View style={styles.statItem}>
                    <Text style={styles.statValue}>{formatPrice(Math.round(stats.high * 100))}</Text>
                    <Text style={styles.statLabel}>Hoest</Text>
                  </View>
                  <View style={styles.statDivider} />
                  <View style={styles.statItem}>
                    <Text style={styles.statValue}>{stats.count}</Text>
                    <Text style={styles.statLabel}>Salg</Text>
                  </View>
                </View>
              )}

              <View style={styles.sourceFilterRow}>
                {(['all', 'cardladder', '130point', 'ebay_sold'] as const).map(f => (
                  <TouchableOpacity
                    key={f}
                    style={[styles.sourceChip, activeFilter === f && styles.sourceChipActive]}
                    onPress={() => setActiveFilter(f)}>
                    <Text style={[styles.sourceChipText, activeFilter === f && styles.sourceChipTextActive]}>
                      {f === 'all' ? 'Alle' : f === 'cardladder' ? 'CardLadder' : f === '130point' ? '130point' : 'eBay Solgt'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.compsHeading}>Solgte priser</Text>
            </View>
          )}
          renderItem={({ item }) => (
            <View style={styles.compRow}>
              <View style={styles.compLeft}>
                <View style={[styles.sourceDot, { backgroundColor: getSourceColor(item.source) }]} />
                <View style={styles.compInfo}>
                  <Text style={styles.compSource}>{getSourceLabel(item.source)}</Text>
                  {item.title ? (
                    <Text style={styles.compTitle} numberOfLines={1}>{item.title}</Text>
                  ) : null}
                  {item.date ? (
                    <Text style={styles.compDate}>{item.date}</Text>
                  ) : null}
                </View>
              </View>
              <Text style={styles.compPrice}>{formatPrice(Math.round(item.price * 100))}</Text>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.noResults}>
              <Text style={styles.noResultsText}>Ingen solgte priser fundet. Proev en anden soegning.</Text>
            </View>
          }
        />
      )}

      {!loading && !result && (
        <View style={styles.emptyState}>
          <Tag size={48} color={Colors.neutral[700]} strokeWidth={1.5} />
          <Text style={styles.emptyTitle}>Soeg efter et kort</Text>
          <Text style={styles.emptyText}>
            Indtast et spillernavn og valgfrit aar/saet for at se seneste solgte priser fra CardLadder, 130point og eBay
          </Text>
        </View>
      )}
    </KeyboardAvoidingView>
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
    ...Typography.small,
    color: Colors.neutral[400],
  },
  searchBar: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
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
  cameraBtnSmall: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.neutral[800],
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.neutral[700],
  },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  inputSmall: {
    backgroundColor: Colors.neutral[800],
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.neutral[700],
  },
  inputSmallText: {
    color: Colors.neutral[0],
    fontSize: 14,
    padding: 0,
  },
  goBtn: {
    backgroundColor: Colors.primary[600],
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 48,
  },
  goBtnDisabled: {
    opacity: 0.6,
  },
  goBtnText: {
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
  loadingState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 60,
    gap: Spacing.md,
  },
  loadingText: {
    ...Typography.body,
    color: Colors.neutral[400],
  },
  listContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 120,
  },
  resultsHeader: {
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  cardSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.neutral[800],
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.neutral[700],
    gap: Spacing.md,
  },
  cardAvatar: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.neutral[700],
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardAvatarText: {
    ...Typography.h4,
    color: Colors.primary[400],
  },
  cardSummaryInfo: {
    flex: 1,
  },
  cardSummaryName: {
    ...Typography.bodyBold,
    color: Colors.neutral[0],
  },
  cardSummaryMeta: {
    ...Typography.small,
    color: Colors.neutral[400],
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: Colors.neutral[800],
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.neutral[700],
  },
  statItem: {
    alignItems: 'center',
  },
  statValue: {
    ...Typography.h4,
    color: Colors.primary[400],
  },
  statLabel: {
    ...Typography.caption,
    color: Colors.neutral[500],
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: Colors.neutral[700],
  },
  sourceFilterRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  sourceChip: {
    paddingVertical: Spacing.sm - 2,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.neutral[800],
    borderWidth: 1,
    borderColor: Colors.neutral[700],
  },
  sourceChipActive: {
    backgroundColor: Colors.primary[600],
    borderColor: Colors.primary[600],
  },
  sourceChipText: {
    ...Typography.caption,
    color: Colors.neutral[400],
  },
  sourceChipTextActive: {
    color: Colors.neutral[0],
    fontWeight: '600',
  },
  compsHeading: {
    ...Typography.h4,
    color: Colors.neutral[0],
  },
  compRow: {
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
  compLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  sourceDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  compInfo: {
    flex: 1,
    gap: 1,
  },
  compSource: {
    ...Typography.smallBold,
    color: Colors.neutral[200],
  },
  compTitle: {
    ...Typography.caption,
    color: Colors.neutral[500],
  },
  compDate: {
    ...Typography.caption,
    color: Colors.neutral[600],
  },
  compPrice: {
    ...Typography.bodyBold,
    color: Colors.primary[400],
  },
  noResults: {
    padding: Spacing.xl,
    alignItems: 'center',
  },
  noResultsText: {
    ...Typography.body,
    color: Colors.neutral[500],
    textAlign: 'center',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 60,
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
    maxWidth: 320,
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.neutral[950],
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  permissionTitle: {
    ...Typography.h2,
    color: Colors.neutral[0],
    marginTop: Spacing.lg,
  },
  permissionText: {
    ...Typography.body,
    color: Colors.neutral[400],
    textAlign: 'center',
    maxWidth: 280,
  },
  permissionButton: {
    backgroundColor: Colors.primary[600],
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.lg,
    marginTop: Spacing.md,
  },
  permissionButtonText: {
    ...Typography.bodyBold,
    color: Colors.neutral[0],
  },
  manualLink: {
    ...Typography.small,
    color: Colors.primary[400],
    marginTop: Spacing.md,
  },
  cameraContainer: {
    flex: 1,
    backgroundColor: Colors.neutral[950],
  },
  camera: {
    flex: 1,
  },
  cameraOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  cameraHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 60,
    paddingHorizontal: Spacing.lg,
  },
  cameraBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.full,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  cameraTitle: {
    ...Typography.h4,
    color: Colors.neutral[0],
  },
  scanFrame: {
    flex: 1,
    marginHorizontal: 40,
    marginVertical: 80,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderColor: Colors.primary[400],
  },
  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 12,
  },
  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 12,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 12,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 12,
  },
  cameraFooter: {
    alignItems: 'center',
    paddingBottom: 60,
    gap: Spacing.md,
  },
  cameraHint: {
    ...Typography.body,
    color: Colors.neutral[0],
  },
  manualSwitchBtn: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  manualSwitchText: {
    ...Typography.small,
    color: Colors.primary[300],
  },
});
