async function githubIdenticonBase64(text) {
  const SIZE = 420;
  const GRID = 5;
  const HALF = Math.ceil(GRID / 2);
  const CELL = 70;
  const MARGIN = CELL / 2;

  const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const hash = new Uint8Array(hashBuf);

  const getBits = (start, count) => {
    const r = [];
    for (let i = 0; i < count; i++) {
      const byte = Math.floor((start + i) / 8);
      const bit = 7 - ((start + i) % 8);
      r.push((hash[byte] >> bit) & 1);
    }
    return r;
  };

  const bitsToInt = (bits) => bits.reduce((a, b) => (a << 1) | b, 0);
  const map = (v, inMin, inMax, outMin, outMax) => outMin + (v - inMin) * (outMax - outMin) / (inMax - inMin);

  const hue = map(bitsToInt(getBits(0, 12)), 0, 4095, 0, 360);
  const sat = map(bitsToInt(getBits(12, 8)), 0, 255, 45, 65);
  const lit = map(bitsToInt(getBits(20, 8)), 0, 255, 55, 75);

  const hsl2rgb = (h, s, l) => {
    s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  };

  const [r, g, b] = hsl2rgb(hue, sat, lit).map(Math.round);

  const gridBits = getBits(40, GRID * HALF);
  const grid = Array.from({ length: GRID }, () => Array(GRID).fill(0));
  for (let row = 0; row < GRID; row++) {
    for (let col = 0; col < HALF; col++) {
      const bit = gridBits[row * HALF + col];
      grid[row][col] = bit;
      grid[row][GRID - 1 - col] = bit;
    }
  }

  const raw = new Uint8Array(SIZE * (SIZE * 3 + 1));
  let offset = 0;
  for (let y = 0; y < SIZE; y++) {
    raw[offset++] = 0;
    for (let x = 0; x < SIZE; x++) {
      const col = Math.floor((x - MARGIN) / CELL);
      const row = Math.floor((y - MARGIN) / CELL);
      const inBounds = x >= MARGIN && x < MARGIN + GRID * CELL &&
                       y >= MARGIN && y < MARGIN + GRID * CELL;
      const painted = inBounds && grid[row]?.[col];
      raw[offset++] = painted ? r : 240;
      raw[offset++] = painted ? g : 240;
      raw[offset++] = painted ? b : 240;
    }
  }

  const adler32 = (data) => {
    let s1 = 1, s2 = 0;
    for (let i = 0; i < data.length; i++) {
      s1 = (s1 + data[i]) % 65521;
      s2 = (s2 + s1) % 65521;
    }
    return (s2 << 16) | s1;
  };

  const u32 = (v) => [(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff];
  const crc32 = (data) => {
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i++) {
      crc ^= data[i];
      for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };

  const chunk = (type, data) => {
    const typeBytes = new TextEncoder().encode(type);
    const body = new Uint8Array(typeBytes.length + data.length);
    body.set(typeBytes);
    body.set(data, typeBytes.length);
    const crc = crc32(body);
    const len = u32(data.length);
    return new Uint8Array([...len, ...body, ...u32(crc)]);
  };

  const adler = u32(adler32(raw));
  let compressed;

  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('deflate');
    const writer = cs.writable.getWriter();
    writer.write(raw);
    writer.close();
    compressed = new Uint8Array(await new Response(cs.readable).arrayBuffer());
  } else {
    const MAX_BLOCK = 65535;
    const blocks = [];
    for (let i = 0; i < raw.length; i += MAX_BLOCK) {
      const end = Math.min(i + MAX_BLOCK, raw.length);
      const len = end - i;
      const isLast = end === raw.length;
      const block = new Uint8Array(5 + len);
      block[0] = isLast ? 1 : 0;
      block[1] = len & 0xff;
      block[2] = (len >>> 8) & 0xff;
      block[3] = ~len & 0xff;
      block[4] = (~len >>> 8) & 0xff;
      block.set(raw.subarray(i, end), 5);
      blocks.push(block);
    }
    const totalLen = blocks.reduce((s, b) => s + b.length, 0);
    compressed = new Uint8Array(totalLen);
    let off = 0;
    for (const block of blocks) { compressed.set(block, off); off += block.length; }
  }

  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = new Uint8Array(13);
  ihdr.set(u32(SIZE));
  ihdr.set(u32(SIZE), 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const zlibHeader = new Uint8Array([0x78, 0x01]);

  const idatData = new Uint8Array(zlibHeader.length + compressed.length + adler.length);
  idatData.set(zlibHeader);
  idatData.set(compressed, zlibHeader.length);
  idatData.set(adler, zlibHeader.length + compressed.length);

  const iend = chunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(
    signature.length +
    chunk('IHDR', ihdr).length +
    chunk('IDAT', idatData).length +
    iend.length
  );
  let p = 0;
  const append = (arr) => { png.set(arr, p); p += arr.length; };
  append(signature);
  append(chunk('IHDR', ihdr));
  append(chunk('IDAT', idatData));
  append(iend);

  let binary = '';
  for (let i = 0; i < png.length; i++) binary += String.fromCharCode(png[i]);
  return 'data:image/png;base64,' + btoa(binary);
}
