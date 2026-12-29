import { database } from './supabase'
import { Upload } from 'tus-js-client'

export const imageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
export const imageAccept = imageTypes.join(',')
export const videoTypes = ['video/mp4', 'video/webm', 'video/quicktime']
export const galleryMediaAccept = [...imageTypes, ...videoTypes].join(',')
export const isGalleryVideoPath = (path: unknown) => typeof path === 'string' && /\.(mp4|webm|mov)$/i.test(path)
export const publicImages = 'church-images'
export const galleryImages = 'church-gallery'
export const documents = 'church-documents'
const imageReferencePattern = /^obpc-media\/([a-f0-9-]{36}\.(?:jpg|png|webp|avif))$/
export const isPublicImageReference = (value: string) => imageReferencePattern.test(value) || /^\/icons\/acervo\/[0-9]+-[0-9]+\.(png|jpg|webp)$/.test(value)
export const publicImageReference = (path: string) => 'obpc-media/' + path

export function publicImageSource(value: string) {
  const match = imageReferencePattern.exec(value)
  return match?.[1] ? database().storage.from(publicImages).getPublicUrl(match[1]).data.publicUrl : undefined
}
const extensions: Record<string, string> = {
  'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp', 'image/avif':'avif', 'application/pdf':'pdf',
  'video/mp4':'mp4', 'video/webm':'webm', 'video/quicktime':'mov',
}

export async function uploadMedia(file: File, bucket: string, album?: string) {
  const galleryVideo = bucket === galleryImages && videoTypes.includes(file.type)
  if (bucket === documents ? file.type !== 'application/pdf' : !imageTypes.includes(file.type) && !galleryVideo) {
    throw new Error(bucket === documents ? 'Escolha um documento PDF.' : bucket === galleryImages ? 'Escolha uma foto ou um vídeo MP4, WebM ou MOV.' : 'Escolha uma imagem JPG, PNG, WebP ou AVIF.')
  }
  if (galleryVideo && file.size > 50 * 1024 * 1024) throw new Error('Use um vídeo de até 50 MB.')
  if (!galleryVideo && file.size > 5 * 1024 * 1024) throw new Error('Use um arquivo de até 5 MB.')
  const folder = bucket === galleryImages ? 'photos/' + (album ? album + '/' : '') : ''
  const path = folder + crypto.randomUUID() + '.' + extensions[file.type]
  const storage = database().storage.from(bucket)
  if (galleryVideo && file.size > 6 * 1024 * 1024) {
    const client = database()
    const { data, error } = await client.auth.getSession()
    if (error) throw error
    if (!data.session) throw new Error('Entre na conta de gestão para enviar o vídeo.')
    const projectRef = new URL(import.meta.env.VITE_SUPABASE_URL).hostname.split('.')[0]
    await new Promise<void>((resolve, reject) => {
      const upload = new Upload(file, {
        endpoint: `https://${projectRef}.storage.supabase.co/storage/v1/upload/resumable`,
        retryDelays: [0, 3000, 5000, 10000, 20000],
        headers: { authorization: `Bearer ${data.session!.access_token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        chunkSize: 6 * 1024 * 1024,
        metadata: { bucketName: bucket, objectName: path, contentType: file.type, cacheControl: '31536000' },
        onError: reject,
        onSuccess: () => resolve(),
      })
      upload.start()
    })
  } else {
    const { error } = await storage.upload(path, file, { contentType: file.type, cacheControl: bucket === publicImages || bucket === galleryImages ? '31536000' : '0' })
    if (error) throw error
  }
  return { path }
}
