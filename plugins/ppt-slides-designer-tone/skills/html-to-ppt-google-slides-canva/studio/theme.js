/* Read a local PowerPoint theme without importing slide content or assets. */
(() => {
  'use strict';
  const drawing = new Set(['http://schemas.openxmlformats.org/drawingml/2006/main',
                           'http://purl.oclc.org/ooxml/drawingml/main']);
  const invalid = 'Could not read a PowerPoint theme. Save a fresh copy with one theme and no macros.';
  function requireField(ok) {
    if (!ok) throw new Error(invalid);
  }
  function child(parent,name,optional=false) {
    const found=[...parent.children].filter(x=>x.namespaceURI===parent.namespaceURI && x.localName===name);
    requireField(found.length===1 || optional && !found.length);
    return found[0];
  }
  function colour(scheme,key) {
    const role=child(scheme,key), node=role.firstElementChild;
    requireField(role.children.length===1 && node.namespaceURI===role.namespaceURI && !node.children.length);
    // A system colour uses the stored value, never the current device theme.
    const hex=node.localName==='srgbClr' ? node.getAttribute('val') :
              node.localName==='sysClr' ? node.getAttribute('lastClr') : '';
    requireField(/^[0-9a-f]{6}$/i.test(hex));
    return '#'+hex.toUpperCase();
  }
  function candidate(root) {
    requireField(root.localName==='theme' && drawing.has(root.namespaceURI));
    const parts=child(root,'themeElements'), scheme=child(parts,'clrScheme');
    const primary=colour(scheme,'dk1'), paper=colour(scheme,'lt1'), accent=colour(scheme,'accent1');
    const fonts=child(parts,'fontScheme',true), warnings=[];
    function face(key) {
      const group=fonts && child(fonts,key,true);
      const name=group && child(group,'latin',true)?.getAttribute('typeface')?.trim();
      // Match ToneExport's font grammar and the project model's UTF-16 limit.
      if (name && name.length<=45 && /^[\p{L}\p{N} .-]+$/u.test(name) && /\p{L}/u.test(name)) return name;
      warnings.push((key==='majorFont'?'Heading':'Body')+' font unavailable in the theme. Using Arial.');
      return 'Arial';
    }
    const heading=face('majorFont'), paragraph=face('minorFont');
    if (window.Tone.contrast(primary,paper)<4.5) warnings.push('Ink and paper have low contrast. Review text before sharing.');
    if (window.Tone.contrast(accent,paper)<3) warnings.push('The accent is faint on paper. Check charts and labels.');
    return {primary,paper,accent,heading,paragraph,warnings};
  }
  async function read(file) {
    if (!(file instanceof Blob) || !/\.(?:pptx|potx)$/i.test(file.name) || !file.size || file.size>32*1024*1024)
      throw new Error('Choose a PowerPoint file (.pptx or .potx) up to 32 MiB.');
    let root;
    // Never surface part names, parser errors or user-supplied text on failure.
    try { root=await window.ToneImports.themePart(file); }
    catch { throw new Error(invalid); }
    if (root===null) throw new Error('This file has several slide themes. Save a copy with only the one you want.');
    return candidate(root);
  }
  window.ToneTheme=Object.freeze({read});
})();
