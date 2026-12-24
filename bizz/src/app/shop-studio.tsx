import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { uploadShopCover } from '@/features/account/api';
import { useInvalidateAccount, useMyShop } from '@/features/account/hooks';
import { useUserId } from '@/features/auth/AuthProvider';
import { updateShop } from '@/features/posts/api';
import { useShopPosts } from '@/features/posts/hooks';
import { coverUrl } from '@/features/posts/PostTile';
import { useShopReviews } from '@/features/reviews/hooks';
import { Stars } from '@/features/reviews/Stars';
import { saveShopStyle } from '@/features/studio/api';
import { cardShape } from '@/features/studio/cardShape';
import { useAllNameFonts } from '@/features/studio/fonts';
import { FramedAvatar } from '@/features/studio/FramedAvatar';
import { shopInk } from '@/features/studio/ink';
import { ShopBackdrop } from '@/features/studio/ShopBackdrop';
import { ShopHero } from '@/features/studio/ShopHero';
import { fr } from '@/i18n/fr';
import type { Shop } from '@/lib/database.types';
import { toUserMessage } from '@/lib/errors';
import {
  type Ambience,
  AMBIENCE_KEYS,
  ambienceIsPlus,
  ambienceOf,
  AMBIENCES,
  applyAmbience,
  BACKDROPS,
  BANNER_MAX,
  CARD_SHAPES,
  COLORS,
  FRAMES,
  FREE_BACKDROPS,
  FREE_CARD_SHAPES,
  FREE_COLORS,
  FREE_FONTS,
  FREE_FRAMES,
  FREE_HEADERS,
  FREE_PAPERS,
  freeVersion,
  HEADERS,
  LIMITS,
  NAME_FONTS,
  PAPERS,
  parseStyle,
  plusFeatures,
  plusState,
  SHOP_TAGS,
  type ShopColor,
  type ShopStyle,
} from '@/lib/shopStyle';
import { colors, fontScale, media, radius, shopThemes, spacing } from '@/theme/theme';
import { Chip, EmptyState, PillButton, Screen, ScreenHeader, Segmented, Sheet, Text, TextField, Toggle } from '@/ui';
import { Camera, Check, ChevronRight, Sparkles, Star } from '@/ui/icons';

const isFreeColor = (c: string) => (FREE_COLORS as readonly string[]).includes(c);
const dateFr = (iso: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));

/** One group of settings is on screen at a time, so the studio never reads as a long form. */
const TABS = ['ambience', 'cover', 'colors', 'paper', 'profile', 'articles', 'extras'] as const;
type Tab = (typeof TABS)[number];

/** Small star on an option that needs Bizz+ (only shown to shops without Bizz+). */
function PlusMark({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <View style={styles.plusMark} accessibilityLabel={fr.studio.plus}>
      <Star color={colors.textOnPrimary} fill={colors.textOnPrimary} size={9} />
    </View>
  );
}

function PlusPill() {
  return (
    <View style={styles.plusPill}>
      <Star color={colors.textOnPrimary} fill={colors.textOnPrimary} size={10} />
      <Text variant="label" style={styles.plusPillText}>
        {fr.studio.plus}
      </Text>
    </View>
  );
}

function Section({ title, plus, hint, children }: { title: string; plus?: boolean; hint?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text variant="h3">{title}</Text>
        {plus ? <PlusPill /> : null}
      </View>
      {hint ? (
        <Text variant="caption" tone="secondary">
          {hint}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

function Swatch({ color, selected, label, onPress, testID }: { color: string; selected: boolean; label: string; onPress: () => void; testID: string }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={label} onPress={onPress} style={[styles.swatch, selected && styles.swatchOn]} testID={testID}>
      <View style={[styles.swatchFill, { backgroundColor: color }]}>{selected ? <Check color={colors.text} size={18} strokeWidth={3} /> : null}</View>
    </Pressable>
  );
}

/** A visual choice (ambience, pattern, frame, page colour, card shape): a small square drawing with its name under it. */
function Tile({ label, selected, locked, onPress, children, testID }: { label: string; selected: boolean; locked: boolean; onPress: () => void; children: ReactNode; testID: string }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      aria-checked={selected}
      accessibilityLabel={locked ? `${label}, ${fr.studio.plus}` : label}
      onPress={onPress}
      style={styles.tileWrap}
      testID={testID}
    >
      <View style={[styles.tile, selected && styles.tileOn]}>{children}</View>
      <Text variant="caption" tone={selected ? 'default' : 'secondary'} align="center" numberOfLines={1}>
        {label}
      </Text>
      <PlusMark show={locked} />
    </Pressable>
  );
}

/** A choice said in a word (layout of the header, grid): a chip, with the star when it needs Bizz+. */
function Choice({ label, selected, locked, onPress, testID }: { label: string; selected: boolean; locked?: boolean; onPress: () => void; testID: string }) {
  return (
    <View>
      <Chip label={label} selected={selected} onPress={onPress} testID={testID} />
      <PlusMark show={!!locked} />
    </View>
  );
}

/** An ambience in a thumbnail: its cover, the colour of its page, where the picture sits and the shape of its articles. */
function AmbienceSwatch({ ambience }: { ambience: Ambience }) {
  const a = AMBIENCES[ambience];
  const hex = shopThemes[a.color];
  const hex2 = a.color2 ? shopThemes[a.color2] : null;
  const ink = shopInk(a.paper, hex);
  const paper = ink.paper;
  const card = cardShape(a.cards, ink.text).photo;
  const article = [styles.ambienceCard, ink.dark && { backgroundColor: ink.border }, card.borderRadius !== undefined && { borderRadius: Math.min(card.borderRadius, 5) }, a.cards === 'relief' && styles.ambienceRelief];
  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={[styles.ambienceCover, { backgroundColor: hex }]}>
        {hex2 ? <LinearGradient colors={[hex, hex2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} /> : null}
        <ShopBackdrop kind={a.backdrop} color={colors.textOnPrimary} color2={colors.textOnPrimary} />
      </View>
      <View style={[styles.ambiencePage, { backgroundColor: paper }, a.header === 'centered' && styles.ambienceCentered]}>
        <View style={[styles.ambienceDot, { backgroundColor: hex2 ?? hex, borderColor: paper }]} />
        <View style={[styles.ambienceName, { backgroundColor: ink.text }]} />
        <View style={styles.ambienceCards}>
          <View style={article} />
          <View style={article} />
        </View>
      </View>
    </View>
  );
}

function StudioForm({ shop }: { shop: Shop }) {
  const router = useRouter();
  const userId = useUserId();
  const invalidate = useInvalidateAccount();
  const posts = useShopPosts(shop.id).data ?? [];
  const reviews = (useShopReviews(shop.id).data ?? []).filter((r) => !!r.body).slice(0, 6);
  const fontFamily = useAllNameFonts();
  const plan = plusState(shop.plus_until);
  const plus = plan === 'active';
  const [tab, setTab] = useState<Tab>('ambience');
  const [color, setColorValue] = useState<ShopColor>(() => ((COLORS as readonly string[]).includes(shop.theme) ? (shop.theme as ShopColor) : 'orange'));
  const [style, setStyle] = useState<ShopStyle>(() => parseStyle(shop.style));
  const [coverUri, setCoverUri] = useState<string | null>(shop.cover_url);
  const [tagline, setTagline] = useState(shop.tagline ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockOpen, setLockOpen] = useState(false);
  /** Without Bizz+, the preview can show the standard shop: what clients really see. */
  const [clientsView, setClientsView] = useState(false);

  // any change brings the preview back to the seller's own style, so that the change is seen
  const set = <K extends keyof ShopStyle>(key: K, value: ShopStyle[K]) => {
    setClientsView(false);
    setStyle((s) => ({ ...s, [key]: value }));
  };
  const setColor = (c: ShopColor) => {
    setClientsView(false);
    setColorValue(c);
  };
  const locked = !plus; // without Bizz+: its options carry a star, and can be tried and saved all the same
  const used = plusFeatures(color, style);
  const waiting = locked && used.length > 0;
  const shown = waiting && clientsView ? freeVersion(color, style) : { color, style };
  const hex = shopThemes[color];
  const hex2 = style.color2 ? shopThemes[style.color2] : null;
  const pinnedMax = LIMITS.plus.pinned;
  const tagsMax = LIMITS.plus.tags;
  const ambience = ambienceOf(color, style);

  const pickCover = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [16, 9], quality: 0.9 });
    const asset = result.canceled ? null : result.assets[0];
    if (asset) setCoverUri(asset.uri);
  };
  const pickAmbience = (key: Ambience) => {
    const next = applyAmbience(key, style);
    setClientsView(false);
    setColorValue(next.color);
    setStyle(next.style);
  };
  const togglePinned = (id: string) => set('pinned', style.pinned.includes(id) ? style.pinned.filter((x) => x !== id) : style.pinned.length < pinnedMax ? [...style.pinned, id] : style.pinned);
  const toggleTag = (t: (typeof SHOP_TAGS)[number]) => set('tags', style.tags.includes(t) ? style.tags.filter((x) => x !== t) : style.tags.length < tagsMax ? [...style.tags, t] : style.tags);
  const removePlus = () => {
    const free = freeVersion(color, style);
    setLockOpen(false);
    setClientsView(false);
    setColorValue(free.color);
    setStyle(free.style);
  };

  // the look is saved whole, Bizz+ or not: the page shows its standard version until Bizz+ runs
  const save = async () => {
    if (!userId) return;
    setSaving(true);
    setError(null);
    try {
      const newCover = coverUri && !/^https?:/.test(coverUri) ? await uploadShopCover(userId, coverUri) : undefined;
      const nextTagline = tagline.trim() || null;
      if (newCover || nextTagline !== shop.tagline) await updateShop(shop.id, { ...(newCover ? { cover_url: newCover } : {}), tagline: nextTagline });
      await saveShopStyle(color, style);
      await invalidate();
      router.back();
    } catch (e) {
      setError(toUserMessage(e));
      setSaving(false);
    }
  };

  const panels: Record<Tab, ReactNode> = {
    ambience: (
      <Section title={fr.studio.tabs.ambience} hint={fr.studio.ambienceHint}>
        <View style={styles.tileGrid} accessibilityRole="radiogroup">
          {AMBIENCE_KEYS.map((k) => (
            <Tile key={k} label={fr.studio.ambiences[k]} selected={ambience === k} locked={locked && ambienceIsPlus(k)} onPress={() => pickAmbience(k)} testID={`studio-ambience-${k}`}>
              <AmbienceSwatch ambience={k} />
            </Tile>
          ))}
        </View>
      </Section>
    ),
    cover: (
      <>
        <Section title={fr.studio.sections.cover}>
          <Pressable accessibilityRole="button" accessibilityLabel={coverUri ? fr.shop.coverChange : fr.shop.cover} onPress={pickCover} style={styles.coverPick} testID="shop-cover">
            {coverUri ? <Image source={{ uri: coverUri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
            <View style={styles.coverLabel}>
              <Camera color={colors.text} size={16} />
              <Text variant="button">{coverUri ? fr.shop.coverChange : fr.shop.cover}</Text>
            </View>
          </Pressable>
          <TextField label={fr.shop.tagline} optional={fr.common.optional} value={tagline} onChangeText={setTagline} placeholder={fr.shop.taglinePlaceholder} maxLength={60} testID="shop-tagline" />
        </Section>
        <Section title={fr.studio.sections.header}>
          <View style={styles.wrap} accessibilityRole="radiogroup">
            {HEADERS.map((h) => (
              <Choice key={h} label={fr.studio.headers[h]} selected={style.header === h} locked={locked && !FREE_HEADERS.includes(h)} onPress={() => set('header', h)} testID={`studio-header-${h}`} />
            ))}
          </View>
        </Section>
        <Section title={fr.studio.sections.coverZoom} plus={locked}>
          <View style={styles.toggleRow}>
            <Text style={styles.flex}>{fr.studio.coverZoom}</Text>
            <Toggle accessibilityLabel={fr.studio.coverZoom} value={style.coverZoom} onValueChange={(v) => set('coverZoom', v)} testID="studio-cover-zoom" />
          </View>
        </Section>
      </>
    ),
    colors: (
      <>
        <Section title={fr.studio.sections.color}>
          {locked ? (
            // without Bizz+: two titled rows instead of a star on almost every swatch
            <>
              <Text variant="label" tone="secondary" style={styles.colorGroup}>
                {fr.studio.freeColors}
              </Text>
              <View style={styles.swatches} accessibilityRole="radiogroup">
                {COLORS.filter(isFreeColor).map((c) => (
                  <Swatch key={c} color={shopThemes[c]} selected={color === c} label={fr.studio.colors[c]} onPress={() => setColor(c)} testID={`studio-color-${c}`} />
                ))}
              </View>
              <View style={[styles.sectionHead, styles.colorGroup]}>
                <PlusPill />
              </View>
              <View style={styles.swatches} accessibilityRole="radiogroup">
                {COLORS.filter((c) => !isFreeColor(c)).map((c) => (
                  <Swatch key={c} color={shopThemes[c]} selected={color === c} label={`${fr.studio.colors[c]}, ${fr.studio.plus}`} onPress={() => setColor(c)} testID={`studio-color-${c}`} />
                ))}
              </View>
            </>
          ) : (
            <View style={styles.swatches} accessibilityRole="radiogroup">
              {COLORS.map((c) => (
                <Swatch key={c} color={shopThemes[c]} selected={color === c} label={fr.studio.colors[c]} onPress={() => setColor(c)} testID={`studio-color-${c}`} />
              ))}
            </View>
          )}
        </Section>
        <Section title={fr.studio.sections.color2} plus={locked} hint={fr.studio.hints.color2}>
          <View style={styles.swatches} accessibilityRole="radiogroup">
            <Chip label={fr.studio.none} selected={!style.color2} onPress={() => set('color2', null)} testID="studio-color2-none" />
            {COLORS.filter((c) => c !== color).map((c) => (
              <Swatch key={c} color={shopThemes[c]} selected={style.color2 === c} label={fr.studio.colors[c]} onPress={() => set('color2', c)} testID={`studio-color2-${c}`} />
            ))}
          </View>
        </Section>
      </>
    ),
    paper: (
      <>
        <Section title={fr.studio.sections.paper}>
          <View style={styles.tileGrid} accessibilityRole="radiogroup">
            {PAPERS.map((p) => (
              <Tile key={p} label={fr.studio.papers[p]} selected={style.paper === p} locked={locked && !FREE_PAPERS.includes(p)} onPress={() => set('paper', p)} testID={`studio-paper-${p}`}>
                <View style={[StyleSheet.absoluteFill, styles.paperSample, { backgroundColor: shopInk(p, hex).paper }]}>
                  <View style={[styles.paperLine, { backgroundColor: shopInk(p, hex).text }]} />
                  <View style={[styles.paperLine, styles.paperLineShort, { backgroundColor: shopInk(p, hex).secondary }]} />
                </View>
              </Tile>
            ))}
          </View>
        </Section>
        <Section title={fr.studio.sections.pattern} hint={fr.studio.hints.pattern}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tiles}>
            {BACKDROPS.map((b) => (
              <Tile key={b} label={fr.studio.backdrops[b]} selected={style.backdrop === b} locked={locked && !FREE_BACKDROPS.includes(b)} onPress={() => set('backdrop', b)} testID={`studio-backdrop-${b}`}>
                <ShopBackdrop kind={b} color={hex} color2={hex2} />
              </Tile>
            ))}
          </ScrollView>
        </Section>
      </>
    ),
    profile: (
      <>
        <Section title={fr.studio.sections.frame}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tiles}>
            {FRAMES.map((f) => (
              <Tile key={f} label={fr.studio.frames[f]} selected={style.frame === f} locked={locked && !FREE_FRAMES.includes(f)} onPress={() => set('frame', f)} testID={`studio-frame-${f}`}>
                <FramedAvatar name={shop.name} uri={shop.avatar_url} size={36} frame={f} color={hex} color2={hex2} />
              </Tile>
            ))}
          </ScrollView>
        </Section>
        <Section title={fr.studio.sections.font}>
          <View style={styles.wrap}>
            {NAME_FONTS.map((f) => (
              <Pressable
                key={f}
                accessibilityRole="radio"
                accessibilityState={{ selected: style.font === f }}
                accessibilityLabel={fr.studio.fonts[f]}
                onPress={() => set('font', f)}
                style={[styles.fontChip, style.font === f && styles.fontChipOn]}
                testID={`studio-font-${f}`}
              >
                <Text style={[styles.fontSample, fontFamily(f) ? { fontFamily: fontFamily(f) } : null]} numberOfLines={1}>
                  {fr.studio.fonts[f]}
                </Text>
                <PlusMark show={locked && !FREE_FONTS.includes(f)} />
              </Pressable>
            ))}
          </View>
        </Section>
      </>
    ),
    articles: (
      <>
        <Section title={fr.studio.sections.cards}>
          <View style={styles.tileGrid} accessibilityRole="radiogroup">
            {CARD_SHAPES.map((c) => {
              const look = cardShape(c);
              return (
                <Tile key={c} label={fr.studio.cardShapes[c]} selected={style.cards === c} locked={locked && !FREE_CARD_SHAPES.includes(c)} onPress={() => set('cards', c)} testID={`studio-cards-${c}`}>
                  <View style={[c === 'polaroid' ? styles.cardSamplePrint : null]}>
                    <View style={[styles.cardSample, { backgroundColor: hex }, look.photo]} />
                  </View>
                </Tile>
              );
            })}
          </View>
        </Section>
        <Section title={fr.studio.sections.grid}>
          <View style={styles.wrap}>
            <Chip label={fr.studio.grid2} selected={style.grid === 2} onPress={() => set('grid', 2)} testID="studio-grid-2" />
            <Chip label={fr.studio.grid3} selected={style.grid === 3} onPress={() => set('grid', 3)} testID="studio-grid-3" />
          </View>
        </Section>
        <Section title={fr.studio.sections.pinned} hint={fr.studio.hints.pinned(LIMITS.free.pinned, LIMITS.plus.pinned)}>
          {posts.length === 0 ? (
            <Text variant="caption" tone="muted">
              {fr.studio.pinnedEmpty}
            </Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tiles}>
              {posts.map((p) => {
                const rank = style.pinned.indexOf(p.id);
                const uri = coverUrl(p);
                return (
                  <Pressable
                    key={p.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: rank >= 0 }}
                    accessibilityLabel={p.title}
                    onPress={() => togglePinned(p.id)}
                    style={[styles.pinThumb, rank >= 0 && { borderColor: colors.text }]}
                    testID="studio-pin"
                  >
                    {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                    {rank >= 0 ? (
                      <View style={[styles.pinRank, { backgroundColor: hex }]}>
                        <Text variant="label">{rank + 1}</Text>
                      </View>
                    ) : null}
                    <PlusMark show={locked && rank >= LIMITS.free.pinned} />
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </Section>
      </>
    ),
    extras: (
      <>
        <Section title={fr.studio.sections.tags} hint={fr.studio.hints.tags(LIMITS.free.tags, LIMITS.plus.tags)}>
          <View style={styles.wrap}>
            {SHOP_TAGS.map((t) => (
              <Chip key={t} label={fr.studio.tags[t]} selected={style.tags.includes(t)} onPress={() => toggleTag(t)} testID={`studio-tag-${t}`} />
            ))}
          </View>
        </Section>
        <Section title={fr.studio.sections.banner} plus={locked} hint={fr.studio.hints.banner}>
          <TextField
            label={fr.studio.sections.banner}
            optional={fr.common.optional}
            value={style.banner ?? ''}
            onChangeText={(t) => set('banner', t.replace(/\s+/g, ' ').slice(0, BANNER_MAX) || null)}
            placeholder={fr.studio.bannerPlaceholder}
            maxLength={BANNER_MAX}
            testID="studio-banner"
          />
        </Section>
        <Section title={fr.studio.sections.review} plus={locked} hint={fr.studio.hints.review}>
          {reviews.length === 0 ? (
            <Text variant="caption" tone="muted">
              {fr.studio.reviewEmpty}
            </Text>
          ) : (
            <View style={styles.reviews} accessibilityRole="radiogroup">
              <View style={styles.wrap}>
                <Chip label={fr.studio.none} selected={!style.review} onPress={() => set('review', null)} testID="studio-review-none" />
              </View>
              {reviews.map((r) => (
                <Pressable
                  key={r.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: style.review === r.id }}
                  aria-checked={style.review === r.id}
                  onPress={() => set('review', r.id)}
                  style={[styles.review, style.review === r.id && styles.reviewOn]}
                  testID="studio-review"
                >
                  <View style={styles.reviewHead}>
                    <Stars value={r.rating} size={13} />
                    <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.flexShrink}>
                      {r.author_name}
                    </Text>
                  </View>
                  <Text numberOfLines={2}>{r.body}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </Section>
      </>
    ),
  };

  return (
    <Screen
      footer={
        <>
          {error ? (
            <Text variant="caption" tone="danger" align="center" testID="studio-error">
              {error}
            </Text>
          ) : null}
          {waiting ? (
            <Pressable accessibilityRole="button" onPress={() => setLockOpen(true)} style={styles.waiting} testID="studio-plus-line">
              <PlusPill />
              <Text variant="caption" style={styles.flex} numberOfLines={2}>
                {`${fr.studio.plusCount(used.length)} · ${fr.studio.plusWaiting}`}
              </Text>
              <ChevronRight color={colors.textSecondary} size={16} />
            </Pressable>
          ) : null}
          <PillButton label={fr.common.save} variant="accent" size="lg" fullWidth loading={saving} onPress={() => void save()} testID="studio-save" />
        </>
      }
    >
      <ScreenHeader title={fr.studio.title} />
      <View style={styles.planRow} testID="studio-plan">
        <Sparkles color={plus ? colors.accentText : colors.textSecondary} size={18} />
        <Text variant="bodyStrong" style={styles.flexShrink}>
          {plus && shop.plus_until ? fr.studio.planPlus(dateFr(shop.plus_until)) : plan === 'ended' ? fr.studio.planEnded : fr.studio.planFree}
        </Text>
      </View>
      {locked ? (
        <Text variant="caption" tone="secondary" style={styles.planHint} testID="studio-plan-hint">
          {plan === 'ended' && used.length > 0 ? fr.studio.plusEnded : fr.studio.planFreeHint}
        </Text>
      ) : null}

      <View style={styles.previewHead}>
        <Text variant="label" tone="secondary">
          {fr.studio.preview}
        </Text>
        {waiting ? (
          <View style={styles.views}>
            <Segmented
              label={fr.studio.viewsLabel}
              options={[
                { value: 'mine', label: fr.studio.views.mine, testID: 'studio-view-mine' },
                { value: 'clients', label: fr.studio.views.clients, testID: 'studio-view-clients' },
              ]}
              value={clientsView ? 'clients' : 'mine'}
              onChange={(v) => setClientsView(v === 'clients')}
              testID="studio-view"
            />
          </View>
        ) : null}
      </View>
      <View style={styles.preview} testID="studio-preview">
        <ShopHero
          name={shop.name}
          avatarUrl={shop.avatar_url}
          coverUrl={coverUri}
          tagline={tagline.trim() || null}
          color={shopThemes[shown.color]}
          color2={shown.style.color2 ? shopThemes[shown.style.color2] : null}
          style={shown.style}
          avatarSize={56}
          coverHeight={124}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll} contentContainerStyle={styles.tabs} accessibilityRole="tablist" accessibilityLabel={fr.studio.tabsLabel}>
        {TABS.map((t) => (
          <Chip key={t} label={fr.studio.tabs[t]} selected={tab === t} onPress={() => setTab(t)} testID={`studio-tab-${t}`} />
        ))}
      </ScrollView>
      <View testID={`studio-panel-${tab}`}>{panels[tab]}</View>

      <Sheet visible={lockOpen} onClose={() => setLockOpen(false)} title={fr.studio.lockTitle}>
        <Text tone="secondary" testID="studio-lock">
          {fr.studio.lockBody(used.map((f) => fr.studio.features[f]).join(', '))}
        </Text>
        <View style={styles.sheetActions}>
          <PillButton
            label={fr.studio.discoverPlus}
            variant="accent"
            fullWidth
            icon={<Sparkles color={colors.textOnAccent} size={16} />}
            onPress={() => {
              setLockOpen(false);
              router.push('/publish-more');
            }}
            testID="studio-discover-plus"
          />
          <PillButton label={fr.studio.removePlus} variant="secondary" fullWidth onPress={removePlus} testID="studio-remove-plus" />
        </View>
      </Sheet>
    </Screen>
  );
}

/**
 * Studio boutique : tout ce qui habille la page. Un aperçu en haut, puis un seul groupe de réglages à la
 * fois (ambiance, couverture, couleurs, fond, profil, articles, en plus). Tout peut être essayé et
 * enregistré ; sans Bizz+, la page montre sa version standard et le style attend.
 */
export default function ShopStudioScreen() {
  const router = useRouter();
  const shop = useMyShop();
  if (shop.data) return <StudioForm shop={shop.data} />;
  return (
    <Screen>
      <ScreenHeader title={fr.studio.title} />
      {shop.isPending ? <ActivityIndicator color={colors.primary} style={styles.loader} /> : <EmptyState title={fr.nav.openShop} actionLabel={fr.nav.openShop} onAction={() => router.replace('/open-shop')} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  planHint: { marginTop: 2 },
  previewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 40, marginTop: spacing.md, marginBottom: spacing.sm },
  views: { width: 236 },
  preview: { marginHorizontal: -spacing.screen, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
  // the row of groups goes from edge to edge and scrolls sideways
  tabsScroll: { marginHorizontal: -spacing.screen, marginTop: spacing.lg, flexGrow: 0 },
  tabs: { gap: spacing.sm, paddingHorizontal: spacing.screen },
  section: { marginTop: spacing.lg, gap: spacing.sm },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  plusPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  plusPillText: { color: colors.textOnPrimary },
  colorGroup: { marginTop: spacing.xs },
  plusMark: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.background,
  },
  coverPick: { height: 120, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  coverLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: spacing.md, minHeight: 36 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  swatch: { width: 42, height: 42, borderRadius: 21, padding: 3, borderWidth: 2, borderColor: 'transparent' },
  swatchOn: { borderColor: colors.text },
  swatchFill: { flex: 1, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tiles: { gap: spacing.sm, paddingRight: spacing.sm, paddingTop: 4 },
  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingTop: 4 },
  tileWrap: { width: 76, gap: 4 },
  tile: { width: 76, height: 76, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  tileOn: { borderWidth: 2, borderColor: colors.text },
  // an ambience, drawn small: the cover, then the page with the picture, the name and two articles
  ambienceCover: { height: 28, overflow: 'hidden' },
  ambiencePage: { flex: 1, paddingHorizontal: 8, gap: 4 },
  ambienceCentered: { alignItems: 'center' },
  ambienceDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, marginTop: -9 },
  ambienceName: { width: 30, height: 4, borderRadius: 2, backgroundColor: colors.text },
  ambienceCards: { flexDirection: 'row', gap: 4 },
  ambienceCard: { width: 22, height: 18, borderRadius: 5, backgroundColor: colors.tile },
  ambienceRelief: { borderWidth: 1.5, borderBottomWidth: 3, borderColor: colors.text },
  paperSample: { justifyContent: 'center', paddingHorizontal: 14, gap: 6 },
  paperLine: { height: 5, borderRadius: 3, backgroundColor: colors.text },
  paperLineShort: { width: '60%', backgroundColor: colors.textSecondary },
  cardSample: { width: 34, height: 42, borderRadius: radius.md },
  cardSamplePrint: { backgroundColor: colors.surface, padding: 4, paddingBottom: 10, borderRadius: 4, borderWidth: 1, borderColor: colors.border },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  fontChip: { minHeight: 42, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.chipBorder, backgroundColor: colors.surface, justifyContent: 'center' },
  fontChipOn: { borderWidth: 1.5, borderColor: colors.text, backgroundColor: colors.soft },
  fontSample: { ...fontScale.s17, color: colors.text },
  pinThumb: { width: 72, height: 72 / media.aspect, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.tile, borderWidth: 2, borderColor: 'transparent' },
  pinRank: { position: 'absolute', left: 5, top: 5, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  reviews: { gap: spacing.sm },
  review: { padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: 4 },
  reviewOn: { borderWidth: 2, borderColor: colors.text },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  // one quiet line above « Enregistrer » when the style holds Bizz+ settings that clients do not see yet
  waiting: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: colors.soft },
  sheetActions: { gap: spacing.sm, marginTop: spacing.lg },
});
