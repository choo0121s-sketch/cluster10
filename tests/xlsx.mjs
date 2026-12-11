import vm from 'node:vm';import {readFile} from 'node:fs/promises';
const exported={};const ctx={exports:exported,Buffer,Uint8Array,ArrayBuffer,TextDecoder,TextEncoder,console};vm.runInNewContext(await readFile(new URL('../vendor/xlsx.full.min.js',import.meta.url),'utf8'),ctx);export default exported;
