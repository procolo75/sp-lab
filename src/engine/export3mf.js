// Export: 3MF con i piatti (formato di Bambu Studio, letto da Anycubic Slicer Next, Bambu Studio e OrcaSlicer),
// 3MF semplice (tutti gli slicer) e STL. Zip in "store" con CRC32, come in SP Lab.
(function (root) {
  const SS = root.SS;

  const n4 = (v) => { const s = (Math.round(v * 10000) / 10000).toString(); return s === '-0' ? '0' : s; };
  const esc = (s) => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    const enc = new TextEncoder(); const chunks = []; const central = []; let offset = 0;
    const d = new Date(); const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1); const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const [name, content] of files) {
      const raw = typeof content === 'string' ? enc.encode(content) : content; const nm = enc.encode(name); const crc = crc32(raw);
      // deflate con fflate se c'è (il 3MF pesa un sesto), se no "store"
      const packed = root.fflate && raw.length > 512 ? root.fflate.deflateSync(raw, { level: 6 }) : null;
      const method = packed && packed.length < raw.length ? 8 : 0, data = method ? packed : raw;
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, method, true);
      lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, raw.length, true);
      lh.setUint16(26, nm.length, true); lh.setUint16(28, 0, true);
      chunks.push(new Uint8Array(lh.buffer), nm, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, method, true);
      ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, raw.length, true);
      ch.setUint16(28, nm.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), nm);
      offset += 30 + nm.length + data.length;
    }
    const cSize = central.reduce((s, c) => s + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cSize, true); end.setUint32(16, offset, true);
    const all = [...chunks, ...central, new Uint8Array(end.buffer)]; const total = all.reduce((s, c) => s + c.length, 0);
    const out = new Uint8Array(total); let p = 0; for (const c of all) { out.set(c, p); p += c.length; } return out;
  }

  // mesh XML; dx, dy, dz spostano i vertici
  function meshXML(mesh, dx = 0, dy = 0, dz = 0) {
    const { pos, tri } = mesh, parts = ['<mesh><vertices>'];
    for (let k = 0; k < pos.length; k += 3) parts.push(`<vertex x="${n4(pos[k] + dx)}" y="${n4(pos[k + 1] + dy)}" z="${n4(pos[k + 2] + dz)}"/>`);
    parts.push('</vertices><triangles>');
    for (let k = 0; k < tri.length; k += 3) parts.push(`<triangle v1="${tri[k]}" v2="${tri[k + 1]}" v3="${tri[k + 2]}"/>`);
    parts.push('</triangles></mesh>');
    return parts.join('');
  }
  const uuid = (a, b) => `${a.toString(16).padStart(8, '0')}-5353-4c03-9d28-${b.toString(16).padStart(12, '0')}`;
  const NS = 'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"';
  const CT = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
 <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
 <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
 <Default Extension="config" ContentType="text/xml"/>
 <Default Extension="png" ContentType="image/png"/>
</Types>`;
  const RELS = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`;

  // items: [{ name, plate, mesh }] con mesh in coordinate del piatto (0..bed.w, 0..bed.d, z da 0)
  // plateNames: nome di ogni piatto
  function build3MFPlates(items, nPlates, bed, title, plateNames = []) {
    const objFiles = [], rootObjs = [], buildItems = [], cfgObjs = [], plates = Array.from({ length: nPlates }, () => []);
    items.forEach((it, i) => {
      const meshId = 2 * i + 1, objId = 2 * i + 2, path = `3D/Objects/object_${i + 1}.model`;
      const b = SS.meshBounds(it.mesh), cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2;
      objFiles.push([path, `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" ${NS} xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p">
 <metadata name="BambuStudio:3mfVersion">1</metadata>
 <resources>
  <object id="${meshId}" p:UUID="${uuid(i + 1, 1)}" type="model">
   ${meshXML(it.mesh, -cx, -cy, -b.min[2])}
  </object>
 </resources>
 <build/>
</model>`]);
      rootObjs.push(`  <object id="${objId}" p:UUID="${uuid(i + 1, 2)}" type="model">
   <components>
    <component p:path="/${path}" objectid="${meshId}" p:UUID="${uuid(i + 1, 3)}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>
   </components>
  </object>`);
      const [ox, oy] = SS.plateOrigin(it.plate, nPlates, bed);
      const tx = ox + cx, ty = oy + cy, tz = b.min[2];
      buildItems.push(`  <item objectid="${objId}" p:UUID="${uuid(i + 1, 4)}" transform="1 0 0 0 1 0 0 0 1 ${n4(tx)} ${n4(ty)} ${n4(tz)}" printable="1"/>`);
      cfgObjs.push(`  <object id="${objId}">
    <metadata key="name" value="${esc(it.name)}"/>
    <metadata key="extruder" value="${it.ext || 1}"/>
    <part id="${meshId}" subtype="normal_part">
      <metadata key="name" value="${esc(it.name)}"/>
      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>
    </part>
  </object>`);
      plates[it.plate].push(objId);
    });
    let ident = 100;
    const cfgPlates = plates.map((ids, p) => `  <plate>
    <metadata key="plater_id" value="${p + 1}"/>
    <metadata key="plater_name" value="${esc(plateNames[p] || 'Piatto ' + (p + 1))}"/>
    <metadata key="locked" value="false"/>
${ids.map(id => `    <model_instance>
      <metadata key="object_id" value="${id}"/>
      <metadata key="instance_id" value="0"/>
      <metadata key="identify_id" value="${ident++}"/>
    </model_instance>`).join('\n')}
  </plate>`);
    const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" ${NS} xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p">
 <metadata name="Application">BambuStudio-02.00.00.00</metadata>
 <metadata name="BambuStudio:3mfVersion">1</metadata>
 <metadata name="Title">${esc(title)}</metadata>
 <metadata name="Designer">SP Lab</metadata>
 <metadata name="CreationDate">${new Date().toISOString().slice(0, 10)}</metadata>
 <resources>
${rootObjs.join('\n')}
 </resources>
 <build p:UUID="${uuid(0, 5)}">
${buildItems.join('\n')}
 </build>
</model>`;
    const modelRels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${objFiles.map(([p], i) => ` <Relationship Target="/${p}" Id="rel-${i + 1}" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>`).join('\n')}
</Relationships>`;
    const cfg = `<?xml version="1.0" encoding="UTF-8"?>
<config>
${cfgObjs.join('\n')}
${cfgPlates.join('\n')}
</config>
`;
    return zip([['[Content_Types].xml', CT], ['_rels/.rels', RELS], ['3D/3dmodel.model', model], ['3D/_rels/3dmodel.model.rels', modelRels], ...objFiles, ['Metadata/model_settings.config', cfg]]);
  }

  // 3MF semplice (core spec, mesh in linea): va bene per PrusaSlicer, Cura, ecc.
  function build3MFPlain(items, title) {
    const objs = [], build = [];
    items.forEach((it, i) => {
      const b = SS.meshBounds(it.mesh), cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2;
      objs.push(`<object id="${i + 1}" name="${esc(it.name)}" type="model">${meshXML(it.mesh, -cx, -cy, -b.min[2])}</object>`);
      build.push(`<item objectid="${i + 1}" transform="1 0 0 0 1 0 0 0 1 ${n4(cx)} ${n4(cy)} ${n4(b.min[2])}"/>`);
    });
    const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="it-IT" ${NS}>
<metadata name="Title">${esc(title)}</metadata>
<metadata name="Application">SP Lab</metadata>
<resources>
${objs.join('\n')}
</resources>
<build>
${build.join('\n')}
</build>
</model>`;
    return zip([['[Content_Types].xml', CT], ['_rels/.rels', RELS], ['3D/3dmodel.model', model]]);
  }

  function buildSTL(meshes) {
    let ntri = 0; for (const m of meshes) ntri += m.tri.length / 3;
    const buf = new ArrayBuffer(84 + ntri * 50); const dv = new DataView(buf);
    const hdr = 'SP Lab'; for (let i = 0; i < hdr.length; i++) dv.setUint8(i, hdr.charCodeAt(i));
    dv.setUint32(80, ntri, true); let o = 84;
    for (const { pos, tri } of meshes) for (let k = 0; k < tri.length; k += 3) {
      const a = tri[k] * 3, b = tri[k + 1] * 3, c = tri[k + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
      for (const v of [nx / l, ny / l, nz / l, pos[a], pos[a + 1], pos[a + 2], pos[b], pos[b + 1], pos[b + 2], pos[c], pos[c + 1], pos[c + 2]]) { dv.setFloat32(o, v, true); o += 4; }
      dv.setUint16(o, 0, true); o += 2;
    }
    return new Uint8Array(buf);
  }

  Object.assign(SS, { zip, crc32, build3MFPlates, build3MFPlain, buildSTL });
})(typeof globalThis !== 'undefined' ? globalThis : this);
