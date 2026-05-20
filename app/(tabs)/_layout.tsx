import { Tabs } from 'expo-router';
import { Search, TrendingUp, Library, Tag } from 'lucide-react-native';
import { Colors } from '@/constants/theme';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: Colors.neutral[900],
          borderTopColor: Colors.neutral[800],
          borderTopWidth: 1,
          height: 88,
          paddingBottom: 32,
          paddingTop: 8,
        },
        tabBarActiveTintColor: Colors.primary[400],
        tabBarInactiveTintColor: Colors.neutral[500],
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Priser',
          tabBarIcon: ({ size, color }) => <Tag size={size} color={color} strokeWidth={2} />,
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: 'Soeg',
          tabBarIcon: ({ size, color }) => <Search size={size} color={color} strokeWidth={2} />,
        }}
      />
      <Tabs.Screen
        name="collection"
        options={{
          title: 'Samling',
          tabBarIcon: ({ size, color }) => <Library size={size} color={color} strokeWidth={2} />,
        }}
      />
      <Tabs.Screen
        name="trending"
        options={{
          title: 'Trending',
          tabBarIcon: ({ size, color }) => <TrendingUp size={size} color={color} strokeWidth={2} />,
        }}
      />
    </Tabs>
  );
}
