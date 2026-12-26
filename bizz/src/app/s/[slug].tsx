import { Redirect, useLocalSearchParams } from 'expo-router';

/** Short web link to a shop: /s/<slug> is the same as /shop/<slug>. */
export default function ShortShopLink() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return <Redirect href={{ pathname: '/shop/[slug]', params: { slug } }} />;
}
