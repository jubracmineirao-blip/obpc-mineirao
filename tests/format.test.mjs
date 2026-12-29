import test from 'node:test'
import assert from 'node:assert/strict'
import { safeUrl, youtubeEmbed, spotifyEmbed, spotifyContentUrl, churchInputTime, formatDate } from '../src/lib/format.ts'

test('links HTTPS e players oficiais', () => {
  assert.equal(safeUrl('javascript:alert(1)'), undefined)
  assert.equal(safeUrl('https://user:pass@example.org'), undefined)
  assert.equal(youtubeEmbed('https://youtu.be/abcdefghijk'), 'https://www.youtube-nocookie.com/embed/abcdefghijk')
  assert.equal(youtubeEmbed('https://youtube.com.evil.example/watch?v=abcdefghijk'), undefined)
  assert.equal(spotifyEmbed('https://open.spotify.com/track/0123456789012345678901'), 'https://open.spotify.com/embed/track/0123456789012345678901')
  assert.equal(spotifyEmbed('https://open.spotify.com/intl-pt/track/7qSzexUzL3H8Fqic0jwDDL?si=4bb7dc5f7d754074'), 'https://open.spotify.com/embed/track/7qSzexUzL3H8Fqic0jwDDL')
  assert.equal(spotifyEmbed('https://open.spotify.com/intl-pt/playlist/0123456789012345678901'), 'https://open.spotify.com/embed/playlist/0123456789012345678901')
  assert.deepEqual(spotifyContentUrl('https://open.spotify.com/intl-pt/playlist/0123456789012345678901?si=test', ['playlist']), {type:'playlist',id:'0123456789012345678901',url:'https://open.spotify.com/playlist/0123456789012345678901'})
  assert.equal(spotifyContentUrl('https://open.spotify.com/track/0123456789012345678901', ['playlist']), undefined)
})

test('horários e datas são apresentados no fuso de Sorocaba', () => {
  assert.equal(churchInputTime('2026-12-18T01:30:00Z'), '2026-12-17T22:30')
  assert.match(formatDate('2026-12-17'), /17 de dezembro de 2026/)
})
