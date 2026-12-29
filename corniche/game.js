/* كورنيش إسكندرية — بروتوتايب مجسم (three.js r128) */
(function () {
  var T = window.THREE;
  var canvas = document.getElementById('gl');
  var W = window.innerWidth, H = window.innerHeight;

  var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  if (T.sRGBEncoding) renderer.outputEncoding = T.sRGBEncoding;
  if (T.ACESFilmicToneMapping) renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;

  var scene = new T.Scene();
  scene.fog = new T.Fog(0xe6d0ae, 160, 780);
  var camera = new T.PerspectiveCamera(60, W / H, 0.4, 2400);

  /* ---------- sky ---------- */
  var skyMat = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new T.Color(0x2f6ea8) },
      mid: { value: new T.Color(0x9dc4dd) },
      bot: { value: new T.Color(0xffdcb0) }
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: [
      'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP;',
      'void main(){',
      '  float h = normalize(vP).y;',
      '  vec3 c = mix(bot, mid, smoothstep(-0.02, 0.22, h));',
      '  c = mix(c, top, smoothstep(0.18, 0.75, h));',
      '  gl_FragColor = vec4(c, 1.0);',
      '}'
    ].join('\n')
  });
  var sky = new T.Mesh(new T.SphereGeometry(1500, 32, 18), skyMat);
  scene.add(sky);

  /* ---------- light: warm afternoon ---------- */
  var hemi = new T.HemisphereLight(0xbfd9f2, 0xb08a5e, 0.5);
  scene.add(hemi);
  var sun = new T.DirectionalLight(0xffc98e, 2.1);
  sun.position.set(-90, 78, 60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -60; sun.shadow.camera.right = 60;
  sun.shadow.camera.top = 60; sun.shadow.camera.bottom = -60;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 420;
  sun.shadow.bias = -0.0016;
  sun.shadow.normalBias = 1.6;
  scene.add(sun);
  scene.add(sun.target);

  /* ---------- canvas texture helpers ---------- */
  function cv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function tex(c, rx, ry) {
    var t = new T.CanvasTexture(c);
    if (T.sRGBEncoding) t.encoding = T.sRGBEncoding;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(rx || 1, ry || 1);
    t.anisotropy = 4;
    return t;
  }

  /* ---------- the corniche curve (a long sweep, like the real one) ---------- */
  var CP = [
    [0, 0], [30, -80], [26, -170], [-16, -258], [-96, -330],
    [-196, -382], [-306, -416], [-420, -436], [-540, -442]
  ];
  var curve = new T.CatmullRomCurve3(
    CP.map(function (p) { return new T.Vector3(p[0], 0, p[1]); }), false, 'catmullrom', 0.4);
  var ROAD_W = 13.0;          /* two lanes */
  var WALK_W = 5.4;
  var LEN = curve.getLength();

  /* samples used for the ribbon + for nearest-point queries */
  var NS = 420;
  var P = [], TG = [], NR = [];
  for (var i = 0; i <= NS; i++) {
    var u = i / NS;
    var p = curve.getPointAt(u);
    var tg = curve.getTangentAt(u).normalize();
    P.push(p); TG.push(tg);
    NR.push(new T.Vector3(-tg.z, 0, tg.x).normalize());
  }

  window.__corniche = { ready: false };

  /* ---------- ribbon builder ---------- */
  function strip(o1, o2, y1, y2, mat, vScale, uA, uB) {
    var pos = [], uv = [], idx = [];
    for (var i = 0; i <= NS; i++) {
      var p = P[i], n = NR[i];
      pos.push(p.x + n.x * o1, y1, p.z + n.z * o1);
      pos.push(p.x + n.x * o2, y2, p.z + n.z * o2);
      var v = (i / NS) * (vScale || 1);
      uv.push(uA === undefined ? 0 : uA, v, uB === undefined ? 1 : uB, v);
    }
    for (var j = 0; j < NS; j++) {
      var a = j * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    var m = new T.Mesh(g, mat);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  /* ---------- asphalt texture ---------- */
  function asphaltTex() {
    var c = cv(256, 256), x = c.getContext('2d');
    x.fillStyle = '#4a4b50'; x.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 5000; i++) {
      var g = 60 + Math.random() * 45;
      x.fillStyle = 'rgba(' + (g | 0) + ',' + (g | 0) + ',' + ((g + 4) | 0) + ',0.5)';
      x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    x.fillStyle = 'rgba(232,232,225,0.92)';
    x.fillRect(122, 0, 12, 150);          /* dashed centre line */
    x.fillRect(10, 0, 7, 256);            /* sea-side edge line */
    x.fillRect(239, 0, 7, 256);           /* land-side edge line */
    return tex(c, 1, 1);
  }
  var roadMat = new T.MeshStandardMaterial({ map: asphaltTex(), roughness: 0.96, metalness: 0.0 });
  strip(-ROAD_W / 2, ROAD_W / 2, 0, 0, roadMat, LEN / 14, 0, 1);

  /* ---------- pavements, kerb, sea wall ---------- */
  function pavingTex(base, line) {
    var c = cv(128, 128), x = c.getContext('2d');
    x.fillStyle = base; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = line; x.lineWidth = 2;
    for (var i = 0; i <= 128; i += 32) {
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.stroke();
      x.beginPath(); x.moveTo(0, i); x.lineTo(128, i); x.stroke();
    }
    return c;
  }
  var walkMat = new T.MeshStandardMaterial({ map: tex(pavingTex('#d9c49b', 'rgba(150,130,100,0.55)'), 1, 1), roughness: 0.95 });
  var kerbMat = new T.MeshStandardMaterial({ color: 0xe8e0cd, roughness: 0.9, side: T.DoubleSide });
  var wallMat = new T.MeshStandardMaterial({ color: 0xe3d5b8, roughness: 0.92, side: T.DoubleSide });

  var KERB_Y = 0.22;
  strip(-ROAD_W / 2 - WALK_W, -ROAD_W / 2, KERB_Y, KERB_Y, walkMat, LEN / 8, 0, 1);
  strip(-ROAD_W / 2, -ROAD_W / 2, KERB_Y, 0.0, kerbMat, 1, 0, 1);          /* kerb face */
  var WALL_O = -ROAD_W / 2 - WALK_W;
  strip(WALL_O, WALL_O, KERB_Y, 1.12, wallMat, 1, 0, 1);                    /* wall face */
  strip(WALL_O - 0.55, WALL_O, 1.12, 1.12, wallMat, 1, 0, 1);               /* wall cap */
  strip(WALL_O - 0.55, WALL_O - 22.0, 1.12, -1.9, new T.MeshStandardMaterial({ color: 0xd8c096, roughness: 1.0 }), 1, 0, 1);
  strip(ROAD_W / 2, ROAD_W / 2 + 7.0, KERB_Y, KERB_Y, walkMat, LEN / 8, 0, 1);
  strip(ROAD_W / 2, ROAD_W / 2, KERB_Y, 0.0, kerbMat, 1, 0, 1);

  /* ---------- rocks along the water line ---------- */
  (function rocks() {
    var geo = new T.DodecahedronGeometry(1, 0);
    var mat = new T.MeshStandardMaterial({ color: 0xc9a97c, roughness: 1.0, flatShading: true });
    var N = 260;
    var inst = new T.InstancedMesh(geo, mat, N);
    inst.castShadow = true; inst.receiveShadow = true;
    var m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), s = new T.Vector3(), v = new T.Vector3();
    for (var i = 0; i < N; i++) {
      var k = (i / N) * NS | 0;
      var p = P[k], n = NR[k];
      var off = WALL_O - 2.2 - Math.random() * 7.5;
      var sc = 0.75 + Math.random() * 1.5;
      v.set(p.x + n.x * off + (Math.random() - 0.5) * 1.2, -0.75 + Math.random() * 0.45, p.z + n.z * off + (Math.random() - 0.5) * 1.2);
      e.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      q.setFromEuler(e); s.set(sc, sc * 0.75, sc);
      m4.compose(v, q, s); inst.setMatrixAt(i, m4);
    }
    scene.add(inst);
  })();

  /* ---------- the sea ---------- */
  var seaUni = T.UniformsUtils.merge([T.UniformsLib.fog, {
    t: { value: 0 },
    deep: { value: new T.Color(0x0a2f4a) },
    shallow: { value: new T.Color(0x3f8fb0) }
  }]);
  var seaMat = new T.ShaderMaterial({
    uniforms: seaUni, fog: true,
    vertexShader: [
      '#include <fog_pars_vertex>',
      'uniform float t; varying float vW; varying vec3 vP;',
      'void main(){',
      '  vec3 p = position;',
      '  float w = sin(p.x*0.045 + t*1.1)*0.62 + sin(p.z*0.062 - t*0.85)*0.5 + sin((p.x+p.z)*0.021 + t*0.6)*0.7;',
      '  p.y += w; vW = w; vP = p;',
      '  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);',
      '  gl_Position = projectionMatrix * mvPosition;',
      '  #include <fog_vertex>',
      '}'
    ].join('\n'),
    fragmentShader: [
      '#include <fog_pars_fragment>',
      'uniform vec3 deep; uniform vec3 shallow;',
      'varying float vW; varying vec3 vP;',
      'void main(){',
      '  float k = clamp(vW*0.55 + 0.5, 0.0, 1.0);',
      '  vec3 c = mix(deep, shallow, k*0.55 + 0.15);',
      '  float far = smoothstep(120.0, 620.0, length(vP - cameraPosition));',
      '  c = mix(c, deep*1.15, far*0.75);',
      '  float spark = pow(max(0.0, sin(vP.x*0.35 + vP.z*0.28 + vP.y*2.0)*0.5+0.5), 30.0) * 0.18;',
      '  c += spark * (1.0 - far);',
      '  gl_FragColor = vec4(c, 1.0);',
      '  #include <fog_fragment>',
      '}'
    ].join('\n')
  });
  var seaGeo = new T.PlaneGeometry(2600, 2600, 90, 90);
  seaGeo.rotateX(-Math.PI / 2);
  var sea = new T.Mesh(seaGeo, seaMat);
  sea.position.set(-260, -1.45, -220);
  scene.add(sea);

  /* ---------- land-side ground ---------- */
  strip(ROAD_W / 2, ROAD_W / 2 + 170, 0.03, 0.03,
    new T.MeshStandardMaterial({ color: 0xd9c7a2, roughness: 1.0 }), 1, 0, 1);

  /* ---------- building facades ---------- */
  function facadeTex(base, trim, win, awning) {
    var c = cv(512, 512), x = c.getContext('2d');
    x.fillStyle = base; x.fillRect(0, 0, 512, 512);
    /* vertical light variation */
    var g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, 'rgba(255,248,232,0.35)');
    g.addColorStop(1, 'rgba(120,96,66,0.22)');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    var floors = 6, cols = 4, fh = 512 / floors, cw = 512 / cols;
    for (var f = 0; f < floors; f++) {
      var y0 = f * fh;
      if (f === floors - 1) {
        /* ground floor: shop fronts */
        x.fillStyle = 'rgba(70,62,52,0.92)';
        for (var k2 = 0; k2 < cols; k2++) {
          x.fillRect(k2 * cw + cw * 0.08, y0 + fh * 0.26, cw * 0.84, fh * 0.62);
          x.fillStyle = awning;
          x.fillRect(k2 * cw + cw * 0.04, y0 + fh * 0.16, cw * 0.92, fh * 0.12);
          x.fillStyle = 'rgba(70,62,52,0.92)';
        }
        x.fillStyle = trim; x.fillRect(0, y0, 512, 8);
        continue;
      }
      x.fillStyle = trim; x.fillRect(0, y0, 512, 9);
      for (var k = 0; k < cols; k++) {
        var x0 = k * cw;
        /* window recess */
        x.fillStyle = 'rgba(58,74,86,0.95)';
        x.fillRect(x0 + cw * 0.26, y0 + fh * 0.20, cw * 0.46, fh * 0.44);
        x.fillStyle = 'rgba(150,180,200,0.35)';
        x.fillRect(x0 + cw * 0.28, y0 + fh * 0.22, cw * 0.42, fh * 0.10);
        x.strokeStyle = trim; x.lineWidth = 3;
        x.strokeRect(x0 + cw * 0.26, y0 + fh * 0.20, cw * 0.46, fh * 0.44);
        /* shutters */
        x.fillStyle = 'rgba(92,116,116,0.75)';
        x.fillRect(x0 + cw * 0.17, y0 + fh * 0.21, cw * 0.08, fh * 0.42);
        x.fillRect(x0 + cw * 0.73, y0 + fh * 0.21, cw * 0.08, fh * 0.42);
        /* balcony slab */
        x.fillStyle = trim;
        x.fillRect(x0 + cw * 0.12, y0 + fh * 0.66, cw * 0.76, 7);
        x.fillStyle = 'rgba(255,250,236,0.55)';
        x.fillRect(x0 + cw * 0.12, y0 + fh * 0.66, cw * 0.76, 3);
        /* railing */
        x.fillStyle = 'rgba(78,70,58,0.6)';
        for (var b = 0; b < 8; b++) x.fillRect(x0 + cw * 0.14 + b * (cw * 0.72 / 8), y0 + fh * 0.48, 3, fh * 0.18);
        x.fillRect(x0 + cw * 0.12, y0 + fh * 0.47, cw * 0.76, 3);
      }
    }
    x.fillStyle = trim; x.fillRect(0, 0, 512, 10);
    return c;
  }
  var FACADES = [
    facadeTex('#dcc79c', '#f3e7c9', '#3d5566', '#b5533f'),
    facadeTex('#d2b98d', '#eddfbe', '#42596b', '#2f6b6b'),
    facadeTex('#e4d2ab', '#fbf0d4', '#38505f', '#8a6a3a'),
    facadeTex('#cbb488', '#e8d9b6', '#47606f', '#6b4f7a')
  ].map(function (c) { return tex(c, 1, 1); });
  var ROOF = new T.MeshStandardMaterial({ color: 0xd7c7a4, roughness: 1.0 });

  var BAL = new T.MeshStandardMaterial({ color: 0xe6dcc6, roughness: 0.9 });
  function addBuilding(sPos, side, w, d, h, fi, row) {
    var k = Math.min(NS, Math.max(0, Math.round(sPos * NS)));
    var p = P[k], n = NR[k];
    var off = side * (ROAD_W / 2 + 12 + d / 2 + row * (d + 7) + Math.random() * 1.6);
    var m = new T.Mesh(new T.BoxGeometry(w, h, d), [
      new T.MeshStandardMaterial({ map: FACADES[fi], roughness: 0.95 }),
      new T.MeshStandardMaterial({ map: FACADES[fi], roughness: 0.95 }),
      ROOF, ROOF,
      new T.MeshStandardMaterial({ map: FACADES[fi], roughness: 0.95 }),
      new T.MeshStandardMaterial({ map: FACADES[fi], roughness: 0.95 })
    ]);
    m.position.set(p.x + n.x * off, h / 2, p.z + n.z * off);
    m.rotation.y = Math.atan2(-n.x, -n.z);
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
    /* protruding balconies on the street facade */
    var floors = Math.max(2, Math.floor(h / 3.3));
    var nb = 2 + ((Math.random() * 2) | 0);
    for (var b = 0; b < nb; b++) {
      var fl = 1 + ((Math.random() * (floors - 1)) | 0);
      var bal = new T.Mesh(new T.BoxGeometry(w * 0.30, 0.26, 1.2), BAL);
      bal.position.set((Math.random() - 0.5) * w * 0.42, -h / 2 + fl * 3.3, d / 2 + 0.6);
      bal.castShadow = true; bal.receiveShadow = true;
      m.add(bal);
      var rail = new T.Mesh(new T.BoxGeometry(w * 0.30, 0.85, 0.1), BAL);
      rail.position.set(bal.position.x, bal.position.y + 0.5, d / 2 + 1.15);
      m.add(rail);
    }
    /* cornice band on top */
    var cor = new T.Mesh(new T.BoxGeometry(w + 0.7, 0.55, d + 0.7), BAL);
    cor.position.set(0, h / 2 + 0.2, 0);
    cor.castShadow = true; m.add(cor);
    /* roof clutter */
    if (Math.random() < 0.7) {
      var t2 = new T.Mesh(new T.BoxGeometry(w * 0.2, 1.7, d * 0.2), ROOF);
      t2.position.set((Math.random() - 0.5) * w * 0.4, h / 2 + 1.1, (Math.random() - 0.5) * d * 0.4);
      t2.castShadow = true; m.add(t2);
    }
  }

  (function city() {
    var s = 0.008;
    while (s < 0.995) {
      var w = 15 + Math.random() * 15;
      var d = 13 + Math.random() * 9;
      var h = 14 + Math.random() * 20 + (Math.random() < 0.16 ? 20 : 0);
      var fi = (Math.random() * FACADES.length) | 0;
      addBuilding(s, 1, w, d, h, fi, 0);
      if (Math.random() < 0.9) addBuilding(s + (Math.random() - 0.5) * 0.004, 1, w * 0.92, d, h * (0.7 + Math.random() * 0.5), (fi + 1 + ((Math.random() * 3) | 0)) % FACADES.length, 1);
      if (Math.random() < 0.55) addBuilding(s + (Math.random() - 0.5) * 0.006, 1, w * 0.85, d, h * (0.55 + Math.random() * 0.4), (fi + 2) % FACADES.length, 2);
      s += (w + 4 + Math.random() * 6) / LEN;
    }
  })();

  /* ---------- parked cars along the land kerb ---------- */
  (function parkedCars() {
    var cols = [0xb9c2c9, 0x8e2f2a, 0x2f3a44, 0xd8d2c4, 0x3b5d43, 0x6a6f74, 0xc9a86b, 0x24313c];
    var glass = new T.MeshStandardMaterial({ color: 0x25313a, roughness: 0.18, metalness: 0.55 });
    var tyre = new T.MeshStandardMaterial({ color: 0x14171a, roughness: 0.95 });
    var N_CARS = 16;
    for (var i = 0; i < N_CARS; i++) {
      var t = 0.035 + (i / N_CARS) * 0.9 + (Math.random() - 0.5) * 0.012;
      var k = Math.min(NS - 2, Math.max(1, Math.round(t * NS)));
      var p = P[k], n = NR[k], q = P[k + 1];
      var off = ROAD_W / 2 - 2.3;
      var g = new T.Group();
      var body = new T.Mesh(new T.BoxGeometry(1.82, 0.72, 4.25), new T.MeshStandardMaterial({ color: cols[i % cols.length], roughness: 0.5, metalness: 0.3 }));
      body.position.y = 0.62; body.castShadow = true; body.receiveShadow = true; g.add(body);
      var cab = new T.Mesh(new T.BoxGeometry(1.64, 0.58, 2.15), glass);
      cab.position.set(0, 1.25, -0.12); cab.castShadow = true; g.add(cab);
      var skirt = new T.Mesh(new T.BoxGeometry(1.86, 0.22, 4.3), new T.MeshStandardMaterial({ color: 0x1b1f23, roughness: 0.9 }));
      skirt.position.y = 0.30; g.add(skirt);
      for (var wI = 0; wI < 4; wI++) {
        var wl = new T.Mesh(new T.CylinderGeometry(0.33, 0.33, 0.22, 10), tyre);
        wl.rotation.z = Math.PI / 2;
        wl.position.set((wI % 2 ? 0.88 : -0.88), 0.33, (wI < 2 ? 1.35 : -1.35));
        g.add(wl);
      }
      var dx = q.x - p.x, dz = q.z - p.z;
      g.position.set(p.x + n.x * off, 0.02, p.z + n.z * off);
      g.rotation.y = Math.atan2(dx, dz);
      scene.add(g);
    }
  })();

  /* ---------- palms (instanced) ---------- */
  (function palms() {
    var N = 46;
    var trunkGeo = new T.CylinderGeometry(0.17, 0.30, 1, 6);
    trunkGeo.translate(0, 0.5, 0);
    var trunkMat = new T.MeshStandardMaterial({ color: 0x8a6a45, roughness: 1.0 });
    var trunks = new T.InstancedMesh(trunkGeo, trunkMat, N);
    trunks.castShadow = true;

    /* crown: 7 fronds built by hand into one geometry */
    var pos = [], nor = [], idx = [], vc = 0;
    for (var f = 0; f < 7; f++) {
      var a = (f / 7) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
      var px = -dz * 0.34, pz = dx * 0.34;
      var L = 2.9 + Math.random() * 0.6, drop = -0.75 - Math.random() * 0.35;
      pos.push(-px, 0, -pz, px, 0, pz, dx * L + px, drop, dz * L + pz, dx * L - px, drop, dz * L - pz);
      for (var q = 0; q < 4; q++) nor.push(0, 1, 0);
      idx.push(vc, vc + 1, vc + 2, vc + 1, vc + 3, vc + 2);
      vc += 4;
    }
    var crownGeo = new T.BufferGeometry();
    crownGeo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    crownGeo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    crownGeo.setIndex(idx);
    var crownMat = new T.MeshStandardMaterial({ color: 0x3f7a3a, roughness: 0.85, side: T.DoubleSide, flatShading: true });
    var crowns = new T.InstancedMesh(crownGeo, crownMat, N);
    crowns.castShadow = true;

    var m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), s3 = new T.Vector3(), v3 = new T.Vector3();
    for (var i = 0; i < N; i++) {
      var k = Math.round((0.03 + (i / N) * 0.94) * NS);
      var p = P[k], n = NR[k];
      var off = -(ROAD_W / 2 + 2.0 + Math.random() * 2.4);
      var hgt = 7.5 + Math.random() * 4.5;
      v3.set(p.x + n.x * off, KERB_Y, p.z + n.z * off);
      e.set(0, Math.random() * 6.28, (Math.random() - 0.5) * 0.06);
      q.setFromEuler(e); s3.set(1, hgt, 1);
      m4.compose(v3, q, s3); trunks.setMatrixAt(i, m4);
      v3.y = KERB_Y + hgt;
      s3.set(1, 1, 1); m4.compose(v3, q, s3); crowns.setMatrixAt(i, m4);
    }
    scene.add(trunks); scene.add(crowns);
  })();

  /* ---------- lamp posts (instanced) ---------- */
  (function lamps() {
    var N = 34;
    var poleGeo = new T.CylinderGeometry(0.09, 0.12, 6.2, 6);
    poleGeo.translate(0, 3.1, 0);
    var poleMat = new T.MeshStandardMaterial({ color: 0x39424a, roughness: 0.7, metalness: 0.35 });
    var poles = new T.InstancedMesh(poleGeo, poleMat, N);
    poles.castShadow = true;
    var headGeo = new T.SphereGeometry(0.28, 10, 8);
    var headMat = new T.MeshStandardMaterial({ color: 0xfff0cf, emissive: 0xffd79a, emissiveIntensity: 1.2, roughness: 0.5 });
    var heads = new T.InstancedMesh(headGeo, headMat, N);
    var m4 = new T.Matrix4(), q = new T.Quaternion(), s3 = new T.Vector3(1, 1, 1), v3 = new T.Vector3();
    for (var i = 0; i < N; i++) {
      var k = Math.round((0.02 + (i / N) * 0.96) * NS);
      var p = P[k], n = NR[k];
      var off = -(ROAD_W / 2 + 0.9);
      v3.set(p.x + n.x * off, KERB_Y, p.z + n.z * off);
      m4.compose(v3, q, s3); poles.setMatrixAt(i, m4);
      v3.y = KERB_Y + 6.3; m4.compose(v3, q, s3); heads.setMatrixAt(i, m4);
    }
    scene.add(poles); scene.add(heads);
  })();

  /* ---------- the tuk-tuk ---------- */
  var tuk = new T.Group();
  scene.add(tuk);
  var wheels = [], TUK_FACE = 0, NAT = 1;
  var shadow = new T.Mesh(new T.CircleGeometry(1.7, 20),
    new T.MeshBasicMaterial({ color: 0x1a1206, transparent: true, opacity: 0.24, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);

  new T.GLTFLoader().load('../plate/tuk.glb', function (gltf) {
    var m = gltf.scene;
    m.traverse(function (o) {
      if (o.isMesh) {
        var src = o.material || {};
        var nm = new T.MeshLambertMaterial({
          color: src.color ? src.color.clone() : new T.Color(0xffffff),
          map: src.map || null
        });
        if (src.map) { if (T.sRGBEncoding) nm.map.encoding = T.sRGBEncoding; nm.map.anisotropy = 4; }
        if (src.transparent) { nm.transparent = true; nm.opacity = src.opacity; }
        if (src.name && /glass/i.test(src.name)) { nm.transparent = true; nm.opacity = 0.45; }
        o.material = nm;
        o.castShadow = false; o.receiveShadow = true;
      }
      if (/^tuk-tuk_wheel/i.test(o.name)) wheels.push(o);
    });
    var box = new T.Box3().setFromObject(m);
    var size = box.getSize(new T.Vector3());
    NAT = Math.max(size.x, size.z);
    var k = 2.85 / (size.z || 1);
    m.scale.setScalar(k);
    box.setFromObject(m);
    m.position.y -= box.min.y;            /* sit on the ground */
    m.position.x -= (box.min.x + box.max.x) / 2;
    m.position.z -= (box.min.z + box.max.z) / 2;
    /* a simple driver so the seat is not empty */
    var drv = new T.Group();
    var torso = new T.Mesh(new T.CylinderGeometry(0.19, 0.22, 0.52, 8), new T.MeshLambertMaterial({ color: 0x2f6fa8 }));
    torso.position.set(0, 1.02, 0.42); drv.add(torso);
    var head = new T.Mesh(new T.SphereGeometry(0.15, 10, 8), new T.MeshLambertMaterial({ color: 0xd8a273 }));
    head.position.set(0, 1.36, 0.40); drv.add(head);
    m.add(drv);
    tuk.add(m);
    window.__tukReady = true;
    var ld = document.getElementById('load');
    ld.style.opacity = '0';
    setTimeout(function () { ld.style.display = 'none'; }, 520);
  }, undefined, function (e) { window.__tukErr = String(e && e.message || e); });

  /* ---------- driving ---------- */
  var pos = new T.Vector3().copy(P[6]);
  var heading = Math.atan2(TG[6].x, TG[6].z);
  var speed = 0, steer = 0;
  var keys = { gas: false, brake: false, left: false, right: false };

  function bindBtn(id, key) {
    var el = document.getElementById(id);
    function on(e) { e.preventDefault(); keys[key] = true; }
    function off(e) { e.preventDefault(); keys[key] = false; }
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
  }
  bindBtn('bG', 'gas'); bindBtn('bB', 'brake'); bindBtn('bL', 'left'); bindBtn('bR', 'right');

  window.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowUp' || e.key === 'w') keys.gas = true;
    if (e.key === 'ArrowDown' || e.key === 's') keys.brake = true;
    if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd') keys.right = true;
  });
  window.addEventListener('keyup', function (e) {
    if (e.key === 'ArrowUp' || e.key === 'w') keys.gas = false;
    if (e.key === 'ArrowDown' || e.key === 's') keys.brake = false;
    if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd') keys.right = false;
  });

  var NEAR = 0, NEAR_D = 1e9;
  function nearest(x, z) {
    var best = 0, bd = 1e18;
    for (var i = 0; i <= NS; i += 2) {
      var dx = P[i].x - x, dz = P[i].z - z;
      var d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = i; }
    }
    NEAR = best; NEAR_D = Math.sqrt(bd);
    return best;
  }

  function step(dt) {
    var acc = keys.gas ? 9.0 : 0;
    if (keys.brake) acc -= 14.0;
    if (!keys.gas && !keys.brake) acc -= speed * 0.9;
    speed += acc * dt;
    speed = Math.max(-4, Math.min(16, speed));

    var turn = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    steer += (turn - steer) * Math.min(1, dt * 8);
    heading += steer * dt * 1.5 * Math.min(1, Math.abs(speed) / 7) * (speed < 0 ? -1 : 1);

    pos.x += Math.sin(heading) * speed * dt;
    pos.z += Math.cos(heading) * speed * dt;

    var k = nearest(pos.x, pos.z);
    var n = NR[k];
    var lat = (pos.x - P[k].x) * n.x + (pos.z - P[k].z) * n.z;
    var lim = ROAD_W / 2 - 1.0;
    if (Math.abs(lat) > lim) {
      var push = lat - Math.sign(lat) * lim;
      pos.x -= n.x * push; pos.z -= n.z * push;
      speed *= 0.82;
    }

    tuk.position.set(pos.x, 0, pos.z);
    tuk.rotation.y = heading + TUK_FACE;
    shadow.position.set(pos.x, 0.05, pos.z);
    shadow.rotation.z = -heading;

    var spin = speed * dt * 2.2;
    for (var i = 0; i < wheels.length; i++) wheels[i].rotation.x += spin;

    /* chase camera (pulled back on portrait screens so the tuk does not fill the frame) */
    var port = Math.min(1, camera.aspect / 1.2);
    var backD = (5.8 + Math.abs(speed) * 0.06) * (1 + (1 - port) * 0.85);
    var back = new T.Vector3(-Math.sin(heading), 0, -Math.cos(heading)).multiplyScalar(backD);
    var side = new T.Vector3(Math.cos(heading), 0, -Math.sin(heading)).multiplyScalar(1.15 * (0.6 + port * 0.4));
    var want = new T.Vector3(pos.x + back.x + side.x, 2.85 + Math.abs(speed) * 0.018 + (1 - port) * 1.1, pos.z + back.z + side.z);
    camera.position.lerp(want, 1 - Math.pow(0.001, dt));
    var look = new T.Vector3(pos.x + Math.sin(heading) * 5.0, 1.5, pos.z + Math.cos(heading) * 5.0);
    camera.lookAt(look);

    sun.position.set(pos.x - 80, 86, pos.z + 70);
    sun.target.position.set(pos.x, 0, pos.z);
    sun.target.updateMatrixWorld();

    sky.position.set(camera.position.x, 0, camera.position.z);
  }

  var spdEl = document.getElementById('spd');
  var last = performance.now(), acc2 = 0;
  function tick(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    step(dt);
    seaUni.t.value += dt;
    acc2 += dt;
    if (acc2 > 0.2) { acc2 = 0; spdEl.textContent = Math.round(Math.abs(speed) * 3.6) + ' كم/س'; }
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    camera.aspect = W / H; camera.updateProjectionMatrix();
    renderer.setSize(W, H, false);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 250); });

  camera.position.set(pos.x - 8, 5, pos.z - 6);
  requestAnimationFrame(tick);

  window.__corniche = {
    ready: true,
    get speed() { return speed; },
    set speed(v) { speed = v; },
    get pos() { return { x: pos.x, z: pos.z }; },
    get heading() { return heading; },
    set heading(v) { heading = v; },
    key: function (k, v) { keys[k] = v; },
    goTo: function (s) {
      var k = Math.round(Math.min(0.999, Math.max(0, s)) * NS);
      pos.copy(P[k]); heading = Math.atan2(TG[k].x, TG[k].z);
    },
    get tukReady() { return !!window.__tukReady; },
    get wheels() { return wheels.length; },
    len: LEN
  };
})();
