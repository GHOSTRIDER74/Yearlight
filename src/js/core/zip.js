/* ==================================================================
   ZIP: makes the copies of the planner small
   ================================================================== */
/* Byte-wise LZW packed 15 bits to a character. Keeps a year of snapshots small. */
const Zip = {
  pack(str) {
    const src = new TextEncoder().encode(str),
      out = [];
    let acc = 0,
      bits = 0,
      dict = new Map(),
      next = 257,
      width = 9;
    const put = code => {
      acc += code * 2 ** bits;
      bits += width;
      while (bits >= 15) {
        const lo = acc % 32768;
        out.push(String.fromCharCode(lo + 48));
        acc = (acc - lo) / 32768;
        bits -= 15;
      }
    };
    if (!src.length) return "0";
    let cur = src[0];
    for (let i = 1; i < src.length; i++) {
      const k = cur * 256 + src[i],
        hit = dict.get(k);
      if (hit !== undefined) {
        cur = hit;
        continue;
      }
      put(cur);
      dict.set(k, next++);
      if (next > 65535) {
        put(256);
        dict = new Map();
        next = 257;
        width = 9;
      } else if (next > 2 ** width) width++;
      cur = src[i];
    }
    put(cur);
    if (bits > 0) out.push(String.fromCharCode(acc + 48));
    let s = "";
    for (let i = 0; i < out.length; i += 8192) s += out.slice(i, i + 8192).join("");
    return src.length.toString(36) + "." + s;
  },
  unpack(z) {
    if (z === "0") return "";
    const dot = z.indexOf("."),
      len = parseInt(z.slice(0, dot), 36),
      out = new Uint8Array(len);
    if (!(len > 0) || dot < 1) throw new Error("bad snapshot");
    let pos = dot + 1,
      acc = 0,
      bits = 0,
      width = 9,
      next = 257,
      n = 0,
      prev = -1;
    let pre = new Int32Array(65536),
      last = new Uint8Array(65536),
      size = new Int32Array(65536);
    const sz = c => (c < 256 ? 1 : size[c]);
    const get = () => {
      while (bits < width) {
        if (pos >= z.length) throw new Error("short snapshot");
        acc += (z.charCodeAt(pos++) - 48) * 2 ** bits;
        bits += 15;
      }
      const m = 2 ** width,
        c = acc % m;
      acc = (acc - c) / m;
      bits -= width;
      return c;
    };
    const emit = c => {
      let L = sz(c),
        at = n + L;
      if (at > len) throw new Error("bad snapshot");
      while (c >= 256) {
        out[--at] = last[c];
        c = pre[c];
      }
      out[--at] = c;
      n += L;
    };
    while (n < len) {
      const c = get();
      if (c === 256) {
        next = 257;
        width = 9;
        prev = -1;
        continue;
      }
      if (prev < 0) {
        emit(c);
        prev = c;
        if (next + 1 > 2 ** width) width++;
        continue;
      }
      if (c > next) throw new Error("bad snapshot");
      const at = n;
      if (c === next) {
        let f = prev;
        while (f >= 256) f = pre[f];
        pre[next] = prev;
        last[next] = f;
        size[next] = sz(prev) + 1;
        emit(c);
      } else {
        emit(c);
        pre[next] = prev;
        last[next] = out[at];
        size[next] = sz(prev) + 1;
      }
      next++;
      prev = c;
      if (next + 1 > 2 ** width && width < 16) width++;
    }
    return new TextDecoder("utf-8", { fatal: true }).decode(out);
  },
};

