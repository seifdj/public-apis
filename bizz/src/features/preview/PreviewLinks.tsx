import { Link, type Href } from 'expo-router';
import { cloneElement, type ComponentProps, type ReactElement } from 'react';
import { Share } from 'react-native';

import { APP_NAME } from '@/config/brand';
import { useSocialActions } from '@/features/social/hooks';
import { fr } from '@/i18n/fr';
import { postLink, shopLink } from '@/lib/links';

type Press = (...args: never[]) => void;
type Card = ReactElement<{ onPress?: Press }>;
interface Action {
  title: string;
  icon: NonNullable<ComponentProps<typeof Link.MenuAction>['icon']>;
  onPress: () => void;
}

/** The link hands its press as `onPress` on a phone and as `onClick` in a browser: the card takes either as its `onPress`. */
function Trigger({ children, onPress, onClick }: { children: Card; onPress?: Press; onClick?: Press }) {
  return cloneElement(children, { onPress: onPress ?? onClick });
}

/**
 * A card that opens a screen. A press opens it, as before. On an iPhone, a finger held on the card shows the
 * screen in a preview with a short menu (the system's own gesture); elsewhere nothing more happens.
 * The card must take the press through its `onPress`, and must not navigate by itself.
 */
function PreviewLink({ href, actions, children }: { href: Href; actions: Action[]; children: Card }) {
  return (
    <Link href={href} asChild>
      <Link.Trigger>
        <Trigger>{children}</Trigger>
      </Link.Trigger>
      <Link.Preview />
      <Link.Menu>
        {actions.map((a) => (
          <Link.MenuAction key={a.title} icon={a.icon} onPress={a.onPress}>
            {a.title}
          </Link.MenuAction>
        ))}
      </Link.Menu>
    </Link>
  );
}

/** A publication: a press opens it; held, its preview with « Enregistrer » and « Partager ». */
export function PostPreviewLink({ id, title, children }: { id: string; title: string; children: Card }) {
  const { save } = useSocialActions();
  return (
    <PreviewLink
      href={{ pathname: '/post/[id]', params: { id } }}
      actions={[
        { title: fr.feed.save, icon: 'bookmark', onPress: () => save.mutate({ postId: id, saved: true }) },
        { title: fr.feed.share, icon: 'square.and.arrow.up', onPress: () => void Share.share({ message: `${title}\n${postLink(id)}` }).catch(() => {}) },
      ]}
    >
      {children}
    </PreviewLink>
  );
}

/** A shop: a press opens its page; held, its preview with « Partager ». */
export function ShopPreviewLink({ slug, name, children }: { slug: string; name: string; children: Card }) {
  return (
    <PreviewLink
      href={{ pathname: '/shop/[slug]', params: { slug } }}
      actions={[{ title: fr.feed.share, icon: 'square.and.arrow.up', onPress: () => void Share.share({ message: `${fr.shop.shareText(name, slug, APP_NAME)}\n${shopLink(slug)}` }).catch(() => {}) }]}
    >
      {children}
    </PreviewLink>
  );
}
