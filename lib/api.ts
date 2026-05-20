import { supabase } from './supabase';

const FUNCTION_URL = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/card-prices`;

function getHeaders() {
  return {
    Authorization: `Bearer ${process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
    Apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
  };
}

export async function searchCards(query: string) {
  const res = await fetch(`${FUNCTION_URL}/search?q=${encodeURIComponent(query)}`, {
    headers: getHeaders(),
  });
  return res.json();
}

export async function getLivePrices(cardId: string, variantId?: string) {
  let url = `${FUNCTION_URL}/live-prices?card_id=${cardId}`;
  if (variantId) url += `&variant_id=${variantId}`;
  const res = await fetch(url, { headers: getHeaders() });
  return res.json();
}

export async function fetchPrices(cardData: {
  player_name: string;
  card_year?: number;
  card_set?: string;
  card_number?: string;
}) {
  const res = await fetch(`${FUNCTION_URL}/fetch-prices`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(cardData),
  });
  return res.json();
}

export async function getTrending() {
  const res = await fetch(`${FUNCTION_URL}/trending`, { headers: getHeaders() });
  return res.json();
}

export async function addVariant(data: {
  card_id: string;
  variant_name: string;
  variant_type?: string;
  print_run?: number;
  is_numbered?: boolean;
}) {
  const res = await fetch(`${FUNCTION_URL}/add-variant`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  return res.json();
}

export async function getUserCollection(userId: string) {
  const { data, error } = await supabase
    .from('user_cards')
    .select('*, cards(*, card_variants(*), card_prices(*))')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function addToCollection(data: {
  user_id: string;
  card_id: string;
  variant_id?: string;
  condition?: string;
  purchase_price_cents?: number;
  notes?: string;
}) {
  const { data: card, error } = await supabase.from('user_cards').insert(data).select('*, cards(*, card_variants(*))').single();
  if (error) throw error;
  return card;
}

export async function removeFromCollection(id: string) {
  const { error } = await supabase.from('user_cards').delete().eq('id', id);
  if (error) throw error;
}

export function formatPrice(ore: number | null | undefined): string {
  if (!ore && ore !== 0) return '-';
  return `${(ore / 100).toFixed(0)} kr`;
}

export function formatPercentChange(pct: number): string {
  const sign = pct >= 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}
