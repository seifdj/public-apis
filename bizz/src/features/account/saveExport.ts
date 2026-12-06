import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Native: writes the export to the cache and opens the share sheet (Fichiers, mail, AirDrop...). */
export async function saveExport(json: string, fileName: string, dialogTitle: string): Promise<void> {
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  await file.write(json);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle });
}
