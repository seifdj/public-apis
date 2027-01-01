import { Redirect, useLocalSearchParams } from 'expo-router';

/** Short web link to a post: /p/<id> is the same as /post/<id>. */
export default function ShortPostLink() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={{ pathname: '/post/[id]', params: { id } }} />;
}
