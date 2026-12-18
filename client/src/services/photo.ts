import { api } from './backend.js'
import { AVATAR_SIZE, PHOTO_PATTERN } from '../../../shared/game.js'
import type { Photo } from '../../../shared/game.js'

export interface Preview { image: string; pixels: Uint8Array<ArrayBuffer> }

export async function makePortrait(file?: File): Promise<Preview> {
  let blob: Blob
  if (file) blob = file
  else {
    const response = await api('/api/avatar/telegram', { method: 'POST' })
    if (!response.ok) throw Error(response.status === 404
      ? 'Фото недоступно. Проверьте фото профиля и заново войдите через Telegram.'
      : 'Не удалось получить фото из Telegram. Попробуйте загрузить файл.')
    blob = await response.blob()
  }
  if (blob.size > 12 * 1024 * 1024 || !/^image\/(png|jpeg|webp|heic|heif|avif)$/.test(blob.type)) {
    throw Error('Выберите фото до 12 МБ в формате JPEG, PNG или WebP.')
  }
  const image = new Image()
  const url = URL.createObjectURL(blob)
  try {
    image.src = url
    await image.decode()
    const size = AVATAR_SIZE
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#23392d'
    ctx.fillRect(0, 0, size, size)
    const w = image.naturalWidth, h = image.naturalHeight
    const side = Math.min(w, h)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size)
    const rgba = ctx.getImageData(0, 0, size, size).data
    const pixels = new Uint8Array(size * size * 3)
    for (let i = 0, k = 0; i < rgba.length; i += 4) {
      pixels[k++] = rgba[i]
      pixels[k++] = rgba[i + 1]
      pixels[k++] = rgba[i + 2]
    }
    return { image: canvas.toDataURL(), pixels }
  } catch {
    throw Error('Не удалось открыть фото. Попробуйте JPEG или PNG.')
  } finally { URL.revokeObjectURL(url) }
}

export async function uploadPortrait(preview: Preview): Promise<Photo> {
  const res = await api('/api/avatar', {
    method: 'POST', headers: { 'Content-Type': 'application/octet-stream' },
    body: preview.pixels,
  })
  if (!res.ok) throw Error(res.status === 429 ? 'Слишком часто. Повторите через минуту.' : 'Фото не сохранено. Проверьте подключение.')
  const { avatar } = await res.json()
  if (typeof avatar !== 'string' || !PHOTO_PATTERN.test(avatar)) throw Error('Ошибка сохранения фото.')
  return avatar as Photo
}
