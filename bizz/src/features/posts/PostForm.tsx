import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { CityLite } from '@/features/account/api';
import { CityPicker } from '@/features/account/CityPicker';
import type { DraftImage, PostInput } from '@/features/posts/api';
import { CategoryPicker } from '@/features/posts/CategoryPicker';
import { MediaPicker } from '@/features/posts/MediaPicker';
import { SubcategoryField } from '@/features/posts/SubcategoryField';
import { type DraftVideo, uploadVideo } from '@/features/video/api';
import { useVideoSettings } from '@/features/video/hooks';
import { fr } from '@/i18n/fr';
import type { Audience, PostType, PriceMode } from '@/lib/database.types';
import { OFFER_TYPES } from '@/lib/offer';
import { toUserMessage } from '@/lib/errors';
import { hashtagsToInput, parseHashtags } from '@/lib/hashtags';
import { centsToInput, parsePriceInput, sanitizePriceInput } from '@/lib/price';
import { rhythm, spacing } from '@/theme/theme';
import { Chip, PillButton, Text, TextField, Toggle } from '@/ui';

export interface PostFormValues {
  images: DraftImage[];
  /** One video instead of the photos. */
  video?: DraftVideo | null;
  type: PostType;
  title: string;
  priceMode: PriceMode;
  priceCents: number | null;
  city: CityLite | null;
  categoryId: number | null;
  subcategoryId?: number | null;
  audience?: Audience | null;
  description: string;
  hashtags: string[];
}

export interface PostFormProps {
  initial: PostFormValues;
  /** Types the shop offers (see `formTypes`). One type: the selector is not shown. */
  types?: PostType[];
  submitLabel: string;
  onSubmit: (input: PostInput) => Promise<void>;
}

type Errors = Partial<Record<'images' | 'title' | 'price' | 'category' | 'city', string>>;

/**
 * One-screen form shared by "Publier" and "Modifier". Required: photos or one video, title, price
 * (or "sur devis"), city, category. A video is sent to Mux first, then the publication is written.
 * The server validates everything again.
 */
export function PostForm({ initial, types = [...OFFER_TYPES], submitLabel, onSubmit }: PostFormProps) {
  const [images, setImages] = useState(initial.images);
  const [video, setVideo] = useState<DraftVideo | null>(initial.video ?? null);
  const [progress, setProgress] = useState<string | null>(null);
  const videoSettings = useVideoSettings().data;
  const [type, setType] = useState(initial.type);
  const [title, setTitle] = useState(initial.title);
  const [onQuote, setOnQuote] = useState(initial.priceMode === 'on_quote');
  const [price, setPrice] = useState(centsToInput(initial.priceCents));
  const [city, setCity] = useState(initial.city);
  const [categoryId, setCategoryId] = useState(initial.categoryId);
  const [subcategoryId, setSubcategoryId] = useState(initial.subcategoryId ?? null);
  const [audience, setAudience] = useState(initial.audience ?? null);
  const [description, setDescription] = useState(initial.description);
  const [hashtags, setHashtags] = useState(hashtagsToInput(initial.hashtags));
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clear = (key: keyof Errors) => setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));

  const submit = async () => {
    const priceCents = onQuote ? null : parsePriceInput(price);
    const next: Errors = {};
    if (images.length === 0 && !video) next.images = fr.post.errPhotos;
    if (title.trim().length < 3 || title.trim().length > 80) next.title = fr.post.errTitle;
    if (!onQuote && priceCents === null) next.price = fr.post.errPrice;
    if (!categoryId) next.category = fr.post.errCategory;
    if (!city) next.city = fr.post.errCity;
    setErrors(next);
    if (Object.keys(next).length > 0 || !city || !categoryId) return;

    setSubmitting(true);
    setServerError(null);
    try {
      // the video goes to Mux first; once sent it keeps its id, so a second try does not send it again
      let sent = video;
      if (video && !video.uploadId) {
        const uploadId = await uploadVideo(video, (ratio) => setProgress(fr.video.sending(Math.round(ratio * 100))));
        sent = { ...video, uploadId };
        setVideo(sent);
        setProgress(null);
      }
      await onSubmit({
        images,
        video: sent,
        type,
        title,
        description,
        hashtags: parseHashtags(hashtags),
        priceMode: onQuote ? 'on_quote' : 'fixed',
        priceCents,
        categoryId,
        subcategoryId,
        audience,
        cityId: city.id,
      });
    } catch (e) {
      setServerError(toUserMessage(e));
      setProgress(null);
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.root}>
      <MediaPicker
        images={images}
        onChange={(v) => {
          setImages(v);
          clear('images');
        }}
        video={video}
        onVideoChange={(v) => {
          setVideo(v);
          clear('images');
        }}
        // a video already attached stays editable even if video was switched off since
        videoMaxSeconds={videoSettings?.enabled || video ? (videoSettings?.max_seconds ?? 60) : null}
        progress={progress}
        error={errors.images}
      />

      {types.length > 1 ? (
        <View style={styles.group}>
          <Text variant="label" tone="secondary" style={styles.label}>
            {fr.post.type}
          </Text>
          <View style={styles.chips}>
            {types.map((t) => (
              <Chip key={t} label={fr.post.types[t]} selected={type === t} onPress={() => setType(t)} testID={`post-type-${t}`} />
            ))}
          </View>
        </View>
      ) : null}

      <TextField
        label={fr.post.title}
        value={title}
        onChangeText={(t) => {
          setTitle(t);
          clear('title');
        }}
        placeholder={fr.post.titlePlaceholder}
        maxLength={80}
        error={errors.title}
        testID="post-title"
      />

      {/* « Sur devis » on its own line under the price, not floating beside it */}
      <View style={styles.group}>
        <TextField
          label={fr.post.price}
          value={onQuote ? '' : price}
          onChangeText={(t) => {
            setPrice(sanitizePriceInput(t));
            clear('price');
          }}
          placeholder={onQuote ? fr.post.onQuote : fr.post.pricePlaceholder}
          keyboardType="decimal-pad"
          editable={!onQuote}
          error={errors.price}
          right={
            <Text variant="bodyStrong" tone="secondary">
              €
            </Text>
          }
          testID="post-price"
        />
        <View style={styles.quote}>
          <Text variant="body" tone="secondary">
            {fr.post.onQuoteToggle}
          </Text>
          <Toggle
            accessibilityLabel={fr.post.onQuote}
            value={onQuote}
            onValueChange={(v) => {
              setOnQuote(v);
              clear('price');
            }}
            testID="post-on-quote"
          />
        </View>
      </View>

      <CityPicker
        label={fr.post.city}
        value={city}
        onChange={(c) => {
          setCity(c);
          clear('city');
        }}
        error={errors.city}
      />
      <CategoryPicker
        types={types}
        value={categoryId}
        onChange={(c) => {
          // the details belong to the category: a new one starts without them
          if (c.id !== categoryId) {
            setSubcategoryId(null);
            setAudience(null);
          }
          setCategoryId(c.id);
          clear('category');
        }}
        error={errors.category}
      />
      <SubcategoryField categoryId={categoryId} subcategoryId={subcategoryId} onSubcategoryChange={setSubcategoryId} audience={audience} onAudienceChange={setAudience} />

      <TextField
        label={fr.post.description}
        optional={fr.common.optional}
        value={description}
        onChangeText={setDescription}
        placeholder={fr.post.descriptionPlaceholder}
        maxLength={1000}
        multiline
        testID="post-description"
      />
      <TextField
        label={fr.post.hashtags}
        optional={fr.common.optional}
        value={hashtags}
        onChangeText={setHashtags}
        placeholder={fr.post.hashtagsPlaceholder}
        autoCapitalize="none"
        autoCorrect={false}
        testID="post-hashtags"
      />

      {serverError ? (
        <Text variant="caption" tone="danger" align="center" accessibilityLiveRegion="polite" testID="post-error">
          {serverError}
        </Text>
      ) : null}
      <PillButton label={submitting ? fr.post.publishing : submitLabel} variant="accent" size="lg" fullWidth loading={submitting} onPress={submit} testID="post-submit" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: rhythm.field },
  group: { gap: spacing.sm },
  label: { paddingHorizontal: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
});
