import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { uploadShopCover } from '@/features/account/api';
import { useInvalidateAccount, useMyShop } from '@/features/account/hooks';
import { useUserId } from '@/features/auth/AuthProvider';
import { updateShop } from '@/features/posts/api';
import { useShopPosts } from '@/features/posts/hooks';
import { coverUrl } from '@/features/posts/PostTile';
import { saveShopStyle } from '@/features/studio/api';
import { useAllNameFonts } from '@/features/studio/fonts';
import { FramedAvatar } from '@/features/studio/FramedAvatar';
import { ShopBackdrop } from '@/features/studio/ShopBackdrop';
import { ShopHero } from '@/features/studio/ShopHero';
import { fr } from '@/i18n/fr';
import type { Shop } from '@/lib/database.types';
import { toUserMessage } from '@/lib/errors';
import {
  BACKDROPS,
  BANNER_MAX,
  COLORS,
  FRAMES,
  FREE_BACKDROPS,
  FREE_COLORS,
  FREE_FRAMES,
  FREE_FONTS,
  freeVersion,
  isPlusActive,
  LIMITS,
  NAME_FONTS,
  parseStyle,
  plusFeatures,
  SHOP_TAGS,
  type ShopColor,
  type ShopStyle,
} from '@/lib/shopStyle';
import { colors, fontScale, media, radius, shopThemes, spacing } from '@/theme/theme';
import { Chip, EmptyState, GlassCard, PillButton, Screen, ScreenHeader, Sheet, Text, TextField, Toggle } from '@/ui';
import { Camera, Check, Sparkles, Star } from '@/ui/icons';

const isFreeColor = (c: string) => (FREE_COLORS as readonly string[]).includes(c);
const dateFr = (iso: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));

/** Small star on an option that needs Bizz+ (only shown to free shops). */
function PlusMark({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <View style={styles.plusMark} accessibilityLabel={fr.studio.plus}>
      <Star color={colors.textOnPrimary} fill={colors.textOnPrimary} size={9} />
    </View>
  );
}

function Section({ title, plus, hint, children }: { title: string; plus?: boolean; hint?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text variant="h3">{title}</Text>
        {plus ? (
          <View style={styles.plusPill}>
            <Star color={colors.textOnPrimary} fill={colors.textOnPrimary} size={10} />
            <Text variant="label" style={styles.plusPillText}>
              {fr.studio.plus}
            </Text>
          </View>
        ) : null}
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

/** A visual choice (backdrop, frame): a small square drawing with its name under it. */
function Tile({ label, selected, locked, onPress, children, testID }: { label: string; selected: boolean; locked: boolean; onPress: () => void; children: ReactNode; testID: string }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={label} onPress={onPress} style={styles.tileWrap} testID={testID}>
      <View style={[styles.tile, selected && styles.tileOn]}>{children}</View>
      <Text variant="caption" tone={selected ? 'default' : 'secondary'} align="center" numberOfLines={1}>
        {label}
      </Text>
      <PlusMark show={locked} />
    </Pressable>
  );
}

function StudioForm({ shop }: { shop: Shop }) {
  const router = useRouter();
  const userId = useUserId();
  const invalidate = useInvalidateAccount();
  const posts = useShopPosts(shop.id).data ?? [];
  const fontFamily = useAllNameFonts();
  const plus = isPlusActive(shop.plus_until);
  const [color, setColor] = useState<ShopColor>(() => ((COLORS as readonly string[]).includes(shop.theme) ? (shop.theme as ShopColor) : 'orange'));
  const [style, setStyle] = useState<ShopStyle>(() => parseStyle(shop.style));
  const [coverUri, setCoverUri] = useState<string | null>(shop.cover_url);
  const [tagline, setTagline] = useState(shop.tagline ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockOpen, setLockOpen] = useState(false);

  const set = <K extends keyof ShopStyle>(key: K, value: ShopStyle[K]) => setStyle((s) => ({ ...s, [key]: value }));
  const locked = !plus; // free shop: Bizz+ options are marked, and can be tried in the preview
  const used = plusFeatures(color, style);
  const storedUsesPlus = plusFeatures(shop.theme, parseStyle(shop.style)).length > 0;
  const hex = shopThemes[color];
  const hex2 = style.color2 ? shopThemes[style.color2] : null;
  const pinnedMax = LIMITS.plus.pinned;
  const tagsMax = LIMITS.plus.tags;

  const pickCover = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [16, 9], quality: 0.9 });
    const asset = result.canceled ? null : result.assets[0];
    if (asset) setCoverUri(asset.uri);
  };
  const togglePinned = (id: string) => set('pinned', style.pinned.includes(id) ? style.pinned.filter((x) => x !== id) : style.pinned.length < pinnedMax ? [...style.pinned, id] : style.pinned);
  const toggleTag = (t: (typeof SHOP_TAGS)[number]) => set('tags', style.tags.includes(t) ? style.tags.filter((x) => x !== t) : style.tags.length < tagsMax ? [...style.tags, t] : style.tags);

  const persist = async (c: ShopColor, s: ShopStyle) => {
    if (!userId) return;
    setSaving(true);
    setError(null);
    try {
      const newCover = coverUri && !/^https?:/.test(coverUri) ? await uploadShopCover(userId, coverUri) : undefined;
      const nextTagline = tagline.trim() || null;
      if (newCover || nextTagline !== shop.tagline) await updateShop(shop.id, { ...(newCover ? { cover_url: newCover } : {}), tagline: nextTagline });
      await saveShopStyle(c, s);
      await invalidate();
      router.back();
    } catch (e) {
      setError(toUserMessage(e));
      setSaving(false);
    }
  };
  const save = () => {
    if (!plus && used.length > 0) setLockOpen(true);
    else void persist(color, style);
  };
  const saveFree = () => {
    setLockOpen(false);
    const free = freeVersion(color, style);
    setColor(free.color);
    setStyle(free.style);
    void persist(free.color, free.style);
  };

  return (
    <>
      <GlassCard padding={spacing.md} testID="studio-plan">
        <View style={styles.planRow}>
          <Sparkles color={plus ? colors.primary : colors.textSecondary} size={20} />
          <Text variant="bodyStrong" style={styles.flex}>
            {plus && shop.plus_until ? fr.studio.planPlus(dateFr(shop.plus_until)) : fr.studio.planFree}
          </Text>
        </View>
        {!plus ? (
          <Text variant="caption" tone="secondary" style={styles.planHint}>
            {storedUsesPlus ? fr.studio.plusEnded : fr.studio.planFreeHint}
          </Text>
        ) : null}
      </GlassCard>

      <Text variant="label" tone="secondary" style={styles.previewLabel}>
        {fr.studio.preview}
      </Text>
      <View style={styles.preview} testID="studio-preview">
        <ShopHero name={shop.name} avatarUrl={shop.avatar_url} coverUrl={coverUri} tagline={tagline.trim() || null} color={hex} color2={hex2} style={style} avatarSize={60} coverHeight={150} />
      </View>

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

      <Section title={fr.studio.sections.color}>
        {locked ? (
          // free shop: two titled rows instead of a star on almost every swatch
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
              <View style={styles.plusPill}>
                <Star color={colors.textOnPrimary} fill={colors.textOnPrimary} size={10} />
                <Text variant="label" style={styles.plusPillText}>
                  {fr.studio.plus}
                </Text>
              </View>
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

      <Section title={fr.studio.sections.backdrop}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tiles}>
          {BACKDROPS.map((b) => (
            <Tile key={b} label={fr.studio.backdrops[b]} selected={style.backdrop === b} locked={locked && !FREE_BACKDROPS.includes(b)} onPress={() => set('backdrop', b)} testID={`studio-backdrop-${b}`}>
              <ShopBackdrop kind={b} color={hex} color2={hex2} />
            </Tile>
          ))}
        </ScrollView>
      </Section>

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

      <Section title={fr.studio.sections.coverZoom} plus={locked}>
        <View style={styles.toggleRow}>
          <Text style={styles.flex}>{fr.studio.coverZoom}</Text>
          <Toggle accessibilityLabel={fr.studio.coverZoom} value={style.coverZoom} onValueChange={(v) => set('coverZoom', v)} testID="studio-cover-zoom" />
        </View>
      </Section>

      {error ? (
        <Text variant="caption" tone="danger" align="center" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <PillButton label={fr.common.save} variant="accent" size="lg" fullWidth loading={saving} onPress={save} style={styles.save} testID="studio-save" />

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
          <PillButton label={fr.studio.saveFree} variant="secondary" fullWidth onPress={saveFree} testID="studio-save-free" />
        </View>
      </Sheet>
    </>
  );
}

/** Studio boutique : tout ce qui rend la page belle. La moitié des options en gratuit, toutes avec Bizz+. */
export default function ShopStudioScreen() {
  const router = useRouter();
  const shop = useMyShop();
  return (
    <Screen>
      <ScreenHeader title={fr.studio.title} />
      {shop.data ? (
        <StudioForm shop={shop.data} />
      ) : shop.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : (
        <EmptyState title={fr.nav.openShop} actionLabel={fr.nav.openShop} onAction={() => router.replace('/open-shop')} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  flex: { flex: 1 },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  planHint: { marginTop: spacing.xs },
  previewLabel: { marginTop: spacing.lg, marginBottom: spacing.sm },
  preview: { marginHorizontal: -spacing.screen, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border, paddingTop: spacing.sm },
  section: { marginTop: spacing.xl, gap: spacing.sm },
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
  tileWrap: { width: 76, gap: 4 },
  tile: { width: 76, height: 76, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  tileOn: { borderWidth: 2, borderColor: colors.text },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  fontChip: { minHeight: 42, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.chipBorder, backgroundColor: colors.surface, justifyContent: 'center' },
  fontChipOn: { borderWidth: 1.5, borderColor: colors.text, backgroundColor: colors.soft },
  fontSample: { ...fontScale.s17, color: colors.text },
  pinThumb: { width: 72, height: 72 / media.aspect, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.tile, borderWidth: 2, borderColor: 'transparent' },
  pinRank: { position: 'absolute', left: 5, top: 5, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  error: { marginTop: spacing.lg },
  save: { marginTop: spacing.xl },
  sheetActions: { gap: spacing.sm, marginTop: spacing.lg },
});
