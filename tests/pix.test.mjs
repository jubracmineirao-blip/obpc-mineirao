import {test} from 'node:test'
import assert from 'node:assert/strict'
import {staticPix,crc16} from '../src/lib/pix.ts'
test('PIX estático: valor, chave, tamanho e CRC conhecido',()=>{assert.equal(crc16('123456789'),'29B1');const p=staticPix('obpcmineirao23@gmail.com','OBPC MINEIRÃO','Sorocaba','20,50');assert.ok(p.includes('0124obpcmineirao23@gmail.com'));assert.ok(p.includes('540520.50'));assert.ok(p.includes('6008SOROCABA'));assert.equal(p.slice(-4),crc16(p.slice(0,-4)));for(const input of ['0','-1','2.999','abc','100000000'])assert.throws(()=>staticPix('a@b.com','Igreja','Sorocaba',input));assert.throws(()=>staticPix('a@b.com','Igreja','','20'))})

import QRCode from 'qrcode'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
test('QR Code pode ser lido por um decoder independente',async()=>{const code=staticPix('obpcmineirao23@gmail.com','OBPC MINEIRÃO','SOROCABA','20,50');const png=PNG.sync.read(await QRCode.toBuffer(code,{width:360,margin:4,errorCorrectionLevel:'M'}));const read=jsQR(new Uint8ClampedArray(png.data),png.width,png.height);assert.equal(read?.data,code)})
