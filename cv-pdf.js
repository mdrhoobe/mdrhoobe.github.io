/*
 * Small, dependency-free PDF generator for this English-language CV.
 * Generates a text-searchable A4 PDF on click; nothing is pre-rendered.
 * PDF 1.4, core Helvetica fonts, standard ASCII text and link annotations.
 * Arabic is intentionally handled by cv-ar.html + browser print (RTL shaping).
 */
(function (global) {
  'use strict';
  var WIDTH = 595.28, HEIGHT = 841.89, HEADER = 113, TOP = 133, BOTTOM = 45;
  var SIDE_X = 36, SIDE_W = 179, MAIN_X = 242, MAIN_W = WIDTH - MAIN_X - 36;
  var COLOR = {
    dark: [0.09, 0.105, 0.118], ink: [0.133, 0.153, 0.169],
    mid: [0.329, 0.357, 0.376], muted: [0.45, 0.48, 0.5],
    accent: [0.706, 0.882, 0.259], pale: [0.969, 0.976, 0.965],
    border: [0.87, 0.89, 0.87], white: [1, 1, 1]
  };
  var measurementCanvas = document.createElement('canvas');
  var metrics = measurementCanvas.getContext('2d');
  function n(v) { return Number(v.toFixed(2)); }
  function rgb(c) { return c.map(function (v) { return n(v); }).join(' '); }
  function plain(s) {
    return String(s == null ? '' : s)
      .replace(/[\u2010-\u2015\u2212]/g, '-')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/\u00a0/g, ' ').replace(/[^\x20-\x7e]/g, '?');
  }
  function literal(s) { return '(' + plain(s).replace(/([\\()])/g, '\\$1') + ')'; }
  function tw(text, size, bold) {
    metrics.font = (bold ? 'bold ' : '') + size + 'px Arial';
    return metrics.measureText(plain(text)).width;
  }
  function wrap(text, width, size, bold) {
    var words = plain(text).trim().split(/\s+/);
    if (!words[0]) return [''];
    var lines = [], line = '';
    // 4pt safety margin accounts for small Helvetica/Arial metric differences.
    var limit = width - 4;
    words.forEach(function (word) {
      var candidate = line ? line + ' ' + word : word;
      if (tw(candidate, size, bold) <= limit) { line = candidate; return; }
      if (line) { lines.push(line); line = ''; }
      if (tw(word, size, bold) <= limit) { line = word; return; }
      // Allow unusually long URLs/words without clipping outside the column.
      var fragment = '';
      Array.prototype.forEach.call(word, function (ch) {
        if (fragment && tw(fragment + ch, size, bold) > limit) {
          lines.push(fragment); fragment = '';
        }
        fragment += ch;
      });
      line = fragment;
    });
    if (line) lines.push(line);
    return lines;
  }

  function Document(profile) {
    this.profile = profile;
    this.pages = [];
    this.notes = [];
    this.current = {side: {page: 0, y: TOP}, main: {page: 0, y: TOP}};
    this.ensurePage(0);
  }
  Document.prototype.ensurePage = function (index) {
    while (this.pages.length <= index) {
      var page = {ops: [], links: []};
      this.pages.push(page);
      this.decorations(page, this.pages.length);
    }
    return this.pages[index];
  };
  Document.prototype.rect = function (page, x, y, w, h, fill) {
    page.ops.push(rgb(fill) + ' rg ' + [n(x), n(HEIGHT-y-h), n(w), n(h)].join(' ') + ' re f');
  };
  Document.prototype.stroke = function (page, x1, y1, x2, y2, color, width) {
    page.ops.push(rgb(color) + ' RG ' + n(width || 0.6) + ' w ' +
      n(x1) + ' ' + n(HEIGHT-y1) + ' m ' + n(x2) + ' ' + n(HEIGHT-y2) + ' l S');
  };
  Document.prototype.text = function (page, value, x, y, size, bold, color) {
    page.ops.push('BT /' + (bold ? 'F2' : 'F1') + ' ' + n(size) +
      ' Tf ' + rgb(color || COLOR.ink) + ' rg 1 0 0 1 ' + n(x) +
      ' ' + n(HEIGHT-y-size) + ' Tm ' + literal(value) + ' Tj ET');
  };
  Document.prototype.decorations = function (page, pageNumber) {
    var p = this.profile;
    this.rect(page, 0, 0, WIDTH, 108, COLOR.dark);
    this.rect(page, 0, 108, WIDTH, 5, COLOR.accent);
    this.rect(page, 0, 113, 227, HEIGHT - 113, COLOR.pale);
    this.stroke(page, 226.5, 113, 226.5, HEIGHT - 28, COLOR.border, 0.7);
    this.text(page, p.name, 36, 20, 23, true, COLOR.white);
    this.text(page, p.subtitle, 36, 50, 10, false, COLOR.accent);
    this.text(page, p.location + '   |   ' + p.phone + '   |   ' + p.email, 36, 70, 8.4, false, [0.84, 0.87, 0.86]);
    this.text(page, p.github + '   |   ' + p.linkedin, 36, 88, 8.4, false, [0.84, 0.87, 0.86]);
    page.links.push({url: 'https://' + p.github, x: 36, y: 88, w: 137, h: 13});
    page.links.push({url: 'https://' + p.linkedin, x: 182, y: 88, w: 290, h: 13});
  };
  Document.prototype.room = function (col, size) {
    var cur = this.current[col];
    if (cur.y + size > HEIGHT - BOTTOM) {
      cur.page += 1;
      cur.y = TOP;
      this.ensurePage(cur.page);
    }
    return this.pages[cur.page];
  };
  Document.prototype.heading = function (col, label) {
    var cur = this.current[col], side = col === 'side';
    var page = this.room(col, 36), x = side ? SIDE_X : MAIN_X;
    var width = side ? SIDE_W : MAIN_W;
    this.rect(page, x, cur.y, 3, 11, COLOR.accent);
    this.text(page, plain(label).toUpperCase(), x + 10, cur.y-1, side ? 9 : 10, true);
    this.stroke(page, x+10, cur.y+16, x+width, cur.y+16, COLOR.border, 0.55);
    cur.y += 24;
  };
  Document.prototype.paragraph = function (col, text, style, after) {
    var cur = this.current[col], side = col === 'side';
    var styles = {
      body: [9.5, 13.7, false, COLOR.ink],
      muted: [8.7, 11.9, false, COLOR.mid],
      title: [10.2, 13.6, true, COLOR.ink],
      side: [8.7, 12, false, COLOR.ink],
      sideMuted: [8.25, 11.3, false, COLOR.mid],
      sideTitle: [9.0, 12.3, true, COLOR.ink]
    };
    var st = styles[style] || styles.body;
    var x = side ? SIDE_X : MAIN_X, width = side ? SIDE_W : MAIN_W;
    var lines = wrap(text, width, st[0], st[2]);
    var blockHeight = lines.length * st[1] + (after || 0);
    var page = this.room(col, blockHeight);
    lines.forEach(function (line) {
      this.text(page, line, x, cur.y, st[0], st[2], st[3]);
      cur.y += st[1];
    }, this);
    cur.y += after || 0;
  };
  Document.prototype.bullet = function (col, text, after) {
    var cur = this.current[col], side = col === 'side', x = side ? SIDE_X : MAIN_X;
    var width = side ? SIDE_W : MAIN_W;
    var size = side ? 8.2 : 9.2, leading = side ? 11.2 : 13.1;
    var lines = wrap(text, width-12, size, false);
    var page = this.room(col, lines.length * leading + (after || 0));
    this.rect(page, x+1, cur.y+5.0, 3, 3, side ? COLOR.muted : COLOR.accent);
    lines.forEach(function (line) {
      this.text(page, line, x+11, cur.y, size, false, side ? COLOR.mid : COLOR.ink);
      cur.y += leading;
    }, this);
    cur.y += after || 0;
  };
  Document.prototype.job = function (job) {
    this.paragraph('main', job.title, 'title', 2);
    this.paragraph('main', job.company + '  |  ' + job.dates, 'muted', 6);
    var self = this;
    job.points.forEach(function (v) { self.bullet('main', v, 2.5); });
    this.current.main.y += 7;
  };
  Document.prototype.populate = function () {
    var p = this.profile, self = this;
    this.heading('side', 'Education');
    p.education.forEach(function (v) {
      self.paragraph('side', v.title, 'sideTitle', 2);
      self.paragraph('side', v.institution, 'sideMuted', 2);
      self.paragraph('side', v.date, 'sideMuted', 6);
    });
    this.heading('side', 'Courses & certifications');
    p.certifications.forEach(function (v) {
      self.paragraph('side', v.title, 'sideTitle', 2);
      self.paragraph('side', v.institution + (v.title === 'Full Stack Developer' ? '  |  ' + v.date : ''), 'sideMuted', 2);
      if (v.title !== 'Full Stack Developer') self.paragraph('side', v.date, 'sideMuted', 4);
      // Keep credential titles, issuers and dates; omit repetitive course descriptions.
      if (v.title.indexOf('FAA TRUST') === 0) self.paragraph('side', 'Recreational test only; not Part 107.', 'sideMuted', 2);
      self.current.side.y += 4;
    });
    this.heading('side', 'Languages & interests');
    p.languages.forEach(function (l) { self.paragraph('side', l, 'side', 0); });
    this.current.side.y += 6;
    this.paragraph('side', p.interests.join('  |  '), 'sideMuted', 2);

    this.heading('main', 'Professional profile');
    this.paragraph('main', p.summary, 'body', 10);
    this.heading('main', 'Professional experience');
    p.experience.forEach(function (v) { self.job(v); });
    this.heading('main', 'Technical skills');
    p.skills.forEach(function (pair) { self.paragraph('main', pair[0] + ':  ' + pair[1], 'muted', 0.8); });
  };
  function pdfBytes(document) {
    var objects = [null];
    function add(s) { objects.push(s); return objects.length - 1; }
    function set(i,s) { objects[i] = s; }
    var fontRegular = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    var fontBold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    var pagesRoot = add('');
    var catalog = add('<< /Type /Catalog /Pages ' + pagesRoot + ' 0 R >>');
    var info = add('<< /Title ' + literal(document.profile.name + ' | Curriculum Vitae') +
      ' /Author ' + literal(document.profile.name) +
      ' /Creator (Client-side Portfolio CV Generator) >>');
    var kids = [];
    document.pages.forEach(function (page, i) {
      var ops = page.ops.join('\n');
      var stream = add('<< /Length ' + ops.length + ' >>\nstream\n' + ops + '\nendstream');
      var linkRefs = page.links.map(function (l) {
        var x1 = n(l.x), y1 = n(HEIGHT-l.y-l.h), x2 = n(l.x+l.w), y2 = n(HEIGHT-l.y);
        return add('<< /Type /Annot /Subtype /Link /Rect [' + [x1,y1,x2,y2].join(' ') +
          '] /Border [0 0 0] /A << /S /URI /URI ' + literal(l.url) + ' >> >>');
      });
      var pageObj = add('<< /Type /Page /Parent ' + pagesRoot + ' 0 R /MediaBox [0 0 ' +
        WIDTH + ' ' + HEIGHT + '] /Resources << /Font << /F1 ' + fontRegular +
        ' 0 R /F2 ' + fontBold + ' 0 R >> >> /Contents ' + stream +
        ' 0 R /Annots [' + linkRefs.map(function (r) { return r + ' 0 R'; }).join(' ') + '] >>');
      kids.push(pageObj + ' 0 R');
    });
    set(pagesRoot, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + document.pages.length + ' >>');
    var bytes = '%PDF-1.4\n%CV-PDF\n', offsets = [0];
    for (var i=1; i<objects.length; i++) {
      offsets.push(bytes.length);
      bytes += i + ' 0 obj\n' + objects[i] + '\nendobj\n';
    }
    var startXref = bytes.length;
    bytes += 'xref\n0 ' + objects.length + '\n0000000000 65535 f \n';
    for (var k=1; k<offsets.length; k++) bytes += String(offsets[k]).padStart(10,'0') + ' 00000 n \n';
    bytes += 'trailer\n<< /Size ' + objects.length + ' /Root ' + catalog + ' 0 R /Info ' + info +
      ' 0 R >>\nstartxref\n' + startXref + '\n%%EOF\n';
    return new TextEncoder().encode(bytes);
  }
  // ATS variant: single reading column, standard headings and shared profile data.
  function AtsDocument(profile) {
    Document.call(this, profile);
  }
  AtsDocument.prototype = Object.create(Document.prototype);
  AtsDocument.prototype.constructor = AtsDocument;
  AtsDocument.prototype.decorations = function (page, pageNumber) {
    var p = this.profile, self = this, navy = [0.10, 0.20, 0.31];
    function centered(value, y, size, bold, color) {
      var width = tw(value, size, bold);
      var x = Math.max(40, (WIDTH-width)/2);
      self.text(page, value, x, y, size, bold, color);
      return {x:x,w:width};
    }
    centered(p.name, 27, 21, true, navy);
    centered(this.headingSubtitle || 'IT Support | Networking | Cybersecurity | Python', 55, 11, true, COLOR.ink);
    centered(p.location + ' | ' + p.phone + ' | ' + p.email, 73, 9.5, false, COLOR.mid);
    var urls = ['https://' + p.github, 'https://mdrhoobe.github.io/'];
    var line = urls.join('  |  ');
    var first = centered(line, 88, 9.5, false, COLOR.ink);
    page.links.push({url:urls[0], x:first.x, y:88, w:tw(urls[0],9.5,false), h:12});
    page.links.push({url:urls[1], x:first.x+tw(urls[0]+'  |  ',9.5,false), y:88, w:tw(urls[1],9.5,false), h:12});
    var linkedin = 'https://' + p.linkedin;
    var second = centered(linkedin, 103, 9.5, false, COLOR.ink);
    page.links.push({url:linkedin, x:second.x, y:103, w:second.w, h:12});
    this.stroke(page, 40, 121, WIDTH-40, 121, navy, 0.75);
  };
  AtsDocument.prototype.block = function (rows, after) {
    var self = this, cur = this.current.main, x = 40, width = WIDTH-80;
    var blocks = rows.map(function (row) {
      var size = row[1] || 10, bold = !!row[2];
      return {lines:wrap(row[0], width, size, bold), size:size, bold:bold, leading:size+3};
    });
    var height = blocks.reduce(function (sum, b) { return sum+b.lines.length*b.leading; }, 0)+(after||0);
    // Keep normal job/credential blocks together; exceptionally long blocks may flow.
    if (height <= HEIGHT-BOTTOM-TOP) this.room('main', height);
    blocks.forEach(function (b) {
      b.lines.forEach(function (line) {
        var page = self.room('main', b.leading);
        self.text(page, line, x, cur.y, b.size, b.bold, COLOR.ink);
        cur.y += b.leading;
      });
    });
    cur.y += after||0;
  };
  AtsDocument.prototype.section = function (name) {
    var page = this.room('main', 47), cur = this.current.main;
    var navy = [0.10, 0.20, 0.31];
    this.text(page, name.toUpperCase(), 40, cur.y, 11, true, navy);
    this.stroke(page, 40, cur.y+13.5, WIDTH-40, cur.y+13.5, navy, 0.35);
    cur.y += 19;
  };
  AtsDocument.prototype.populate = function () {
    var self=this, p=this.profile;
    this.section('Professional Summary');
    this.block([['IT professional with experience in technical support, network infrastructure and communications systems. Develops Python and OSINT projects for defensive cybersecurity, with an emphasis on automated testing, documentation and responsible use.']], 9);
    this.section('Technical Skills');
    var relevant=p.skills.filter(function (pair) { return pair[0]!=='UAV' && pair[0]!=='Soft skills'; });
    var skills = relevant.map(function (pair) { return pair[0]+': '+pair[1]; });
    var skillRows = [];
    for (var i=0; i<skills.length; i+=2) skillRows.push([skills.slice(i,i+2).join(' | ')]);
    this.block(skillRows, 6);
    this.section('Professional Experience');
    p.experience.forEach(function (job) {
      var rows=[[job.title,10.5,true],[job.company+' | '+job.dates,9.5,false]];
      var points=job.title.indexOf('UAV')===0 ? job.points.slice(1) : job.points.filter(function (v,i) { return i!==1; });
      points.forEach(function (v) { rows.push(['- '+v]); });
      self.block(rows,5);
    });
    this.section('Education');
    p.education.forEach(function (v) { self.block([[v.title,10.5,true],[v.institution+' | '+v.date]],3); });
    this.section('Selected Project');
    this.block([['Passive Domain OSINT',10.5,true],['Python, Streamlit, RDAP, DNS and certificate transparency metadata.'],['60 automated tests passed on 4 December 2026 (Python 3.13.14).'],['https://github.com/mdrhoobe/passive-domain-osint']],5);
    this.section('Training and Certifications');
    p.certifications.filter(function(v) { return /OSINT|Full Stack|English Language/.test(v.title); }).forEach(function(v) {
      self.block([[v.title+' | '+v.institution+' | '+v.date]],3);
    });
    this.section('Languages');
    this.block([[p.languages.join(' | ')]],0);
  };
  function buildATS(profile) {
    if (!profile || !profile.name || !profile.education || !profile.experience) throw Error('Incomplete CV data');
    var doc = new AtsDocument(profile);
    doc.populate();
    return pdfBytes(doc);
  }
  // Civilian UAV variant: existing qualifications, safety credentials and civil applications.
  function CivilUavDocument(profile) {
    AtsDocument.call(this, profile);
  }
  CivilUavDocument.prototype = Object.create(AtsDocument.prototype);
  CivilUavDocument.prototype.constructor = CivilUavDocument;
  CivilUavDocument.prototype.headingSubtitle = 'Civil UAV Operations | Search and Rescue | Technical Support';
  CivilUavDocument.prototype.populate = function () {
    var p=this.profile, self=this;
    this.section('Professional Summary');
    this.block([['UAV operations and IT support professional with experience in search and rescue, agricultural UAV platforms and equipment support. Background in information technology, networks and technical troubleshooting.']],8);
    this.section('Aviation Training and Credentials');
    p.certifications.filter(function(v) { return /FAA TRUST|EASA Open Category|UK CAA Flyer ID/.test(v.title); }).forEach(function(v) {
      var rows=[[v.title,10.5,true],[v.institution+' | '+v.date,9.5,false]];
      if (v.title.indexOf('FAA TRUST')===0) rows.push(['Recreational safety test only; not a Part 107 certificate.',9.5,false]);
      self.block(rows,4);
    });
    this.section('Professional Experience');
    p.experience.forEach(function(job) {
      var rows=[[job.title,10.5,true],[job.company+' | '+job.dates,9.5,false]];
      if (job.title.indexOf('UAV')===0) {
        rows.push(['- Experience in search and rescue using DJI Phantom, Mavic and Matrice platforms.']);
        rows.push(['- Experience with agricultural UAV platforms and equipment checks.']);
      } else {
        rows.push(['- '+job.points[0]]);
      }
      self.block(rows,5);
    });
    this.section('Technical Skills');
    this.block([['DJI Phantom, Mavic and Matrice platforms; agricultural UAV experience.'],['IT support, equipment troubleshooting, network configuration and Linux.']],6);
    this.section('Education');
    p.education.forEach(function(v) { self.block([[v.title,10.5,true],[v.institution+' | '+v.date]],3); });
    this.section('Languages and Additional Training');
    this.block([[p.languages.join(' | ')]],2);
    p.certifications.filter(function(v) { return /English Language/.test(v.title); }).forEach(function(v) {
      self.block([[v.title+' | '+v.institution+' | '+v.date]],0);
    });
  };
  function buildCivilUAV(profile) {
    if (!profile || !profile.name || !profile.education || !profile.experience) throw Error('Incomplete CV data');
    var doc = new CivilUavDocument(profile);
    doc.populate();
    return pdfBytes(doc);
  }
  function build(profile) {
    if (!profile || !profile.name || !profile.education || !profile.experience) throw Error('Incomplete CV data');
    var doc = new Document(profile);
    doc.populate();
    return pdfBytes(doc);
  }
  function download(profile, format) {
    var ats = format === 'ats';
    var civil = format === 'civil-uav';
    var bytes = civil ? buildCivilUAV(profile) : (ats ? buildATS(profile) : build(profile));
    var objectUrl = URL.createObjectURL(new Blob([bytes], {type:'application/pdf'}));
    var a = document.createElement('a');
    a.href = objectUrl;
    a.download = civil ? 'Mohammed_Ridha_Mansour_Salih_Civil_UAV_CV.pdf' : (ats ? 'Mohammed_Ridha_Mansour_Salih_ATS_CV.pdf' : (profile.outputName || 'Curriculum_Vitae.pdf'));
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 60000);
    return bytes.length;
  }
  global.CvPdfGenerator = {build:build, buildATS:buildATS, buildCivilUAV:buildCivilUAV, download:download};
})(window);
