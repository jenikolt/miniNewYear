// miniNewYear · js/core/materials.js
// Общая библиотека материалов. Модули могут брать готовые и делать локальные клоны.
import * as THREE from 'three';
import { repeated } from './textures.js';

const T = THREE;

export function standard(params) { return new T.MeshStandardMaterial(params); }
export function physical(params) { return new T.MeshPhysicalMaterial(params); }

// Быстрый клон с переопределениями — удобно для локальных вариаций без правки общей палитры.
export function variant(material, overrides = {}) {
  const m = material.clone();
  for (const [k, v] of Object.entries(overrides)) {
    if (k === 'map' && v === true) { if (material.map) m.map = material.map.clone(); }
    else if (k === 'mapRepeat' && material.map) { m.map = material.map.clone(); m.map.wrapS = m.map.wrapT = T.RepeatWrapping; m.map.repeat.set(v[0], v[1]); m.map.needsUpdate = true; }
    else if (k === 'emissive' || k === 'emissiveIntensity') m[k] = v;
    else m[k] = v;
  }
  return m;
}

export function createMaterials(textures) {
  const aniso = textures.anisotropy || 4;
  const map = (tex, rx = 1, ry = rx) => {
    const t = repeated(tex, rx, ry); t.anisotropy = aniso; return t;
  };
  const M = {};

  // ----- Дерево и стены ------------------------------------------------
  M.oak = standard({ map: map(textures.woodOak, 1, 1), roughness: 0.62, metalness: 0 });
  M.oakWarm = standard({ map: map(textures.woodOak, 1.5, 1.5), color: 0xf2d6ae, roughness: 0.5 });
  M.walnut = standard({ map: map(textures.woodWalnut, 1, 1), roughness: 0.58, metalness: 0 });
  M.pine = standard({ map: map(textures.woodPine, 1, 1), roughness: 0.72 });
  M.darkWood = standard({ map: map(textures.woodDark, 1, 1), roughness: 0.56 });
  M.woodBlank = standard({ color: 0x9a6a3e, roughness: 0.65 });
  M.paintWhite = standard({ color: 0xece3d2, roughness: 0.72 });
  M.paintCream = standard({ color: 0xe4d2b2, roughness: 0.8 });
  M.paintGreen = standard({ color: 0x3e5c48, roughness: 0.72 });
  M.paintBlue = standard({ color: 0x65798a, roughness: 0.75 });
  M.plaster = standard({ color: 0xd9c2a0, roughness: 0.96 });
  M.floorLiving = standard({ map: map(textures.parquet, 2.9, 2.7), roughness: 0.56, metalness: 0 });
  M.floorStudy = standard({ map: map(textures.parquetStudy, 2.6, 2.1), color: 0xd6c3ad, roughness: 0.66 });
  M.rugLiving = standard({ map: textures.rugLiving, roughness: 1, metalness: 0, side: T.DoubleSide });
  M.rugWall = standard({ map: textures.rugWall, roughness: 0.98, side: T.DoubleSide });
  M.rugStudy = standard({ map: textures.rugStudy, roughness: 1, side: T.DoubleSide });
  M.trim = standard({ color: 0x4b2f1c, roughness: 0.5 });
  M.trimLight = standard({ color: 0x7c5030, roughness: 0.55 });
  M.skirting = standard({ color: 0x3a2416, roughness: 0.46 });

  // ----- Металлы и блеск ------------------------------------------------
  M.brass = standard({ color: 0xc39a55, metalness: 0.88, roughness: 0.25, envMapIntensity: 1.25 });
  M.brassDark = standard({ color: 0x8a672f, metalness: 0.82, roughness: 0.34, envMapIntensity: 1.1 });
  M.gold = standard({ color: 0xe2b75e, metalness: 0.94, roughness: 0.2, envMapIntensity: 1.45 });
  M.goldBright = standard({ color: 0xffd585, metalness: 0.8, roughness: 0.2, emissive: 0x3a2408, emissiveIntensity: 0.5, envMapIntensity: 1.4 });
  M.silver = standard({ color: 0xc8cccd, metalness: 0.93, roughness: 0.2, envMapIntensity: 1.3 });
  M.chrome = standard({ color: 0xe4e8ea, metalness: 1, roughness: 0.1, envMapIntensity: 1.5 });
  M.steel = standard({ color: 0x8f9699, metalness: 0.86, roughness: 0.34 });
  M.iron = standard({ color: 0x24262a, metalness: 0.65, roughness: 0.5 });
  M.copper = standard({ color: 0xa76a3f, metalness: 0.86, roughness: 0.3 });
  M.tin = standard({ color: 0xb6b3a7, metalness: 0.75, roughness: 0.46 });

  // ----- Керамика, стекло, жидкости ------------------------------------
  M.porcelain = standard({ color: 0xf3eee2, roughness: 0.2, metalness: 0, envMapIntensity: 0.9 });
  M.porcelainWarm = standard({ color: 0xead9ba, roughness: 0.28 });
  M.porcelainBlue = standard({ color: 0xe7ebea, roughness: 0.19, emissive: 0x0b1722, emissiveIntensity: 0.05 });
  M.porcelainDark = standard({ color: 0x23383a, roughness: 0.22 });
  M.terracotta = standard({ color: 0xa25634, roughness: 0.82 });
  M.ceramicGreen = standard({ color: 0x536350, roughness: 0.3 });
  M.ceramicCream = standard({ color: 0xe9dcc0, roughness: 0.36 });
  M.glass = physical({ color: 0xe8f3f1, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.18, depthWrite: false, side: T.DoubleSide, envMapIntensity: 1.4, clearcoat: 1, clearcoatRoughness: 0.06 });
  M.glassWarm = physical({ color: 0xffe1b0, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.28, depthWrite: false, side: T.DoubleSide, envMapIntensity: 1.3 });
  M.glassFrost = physical({ color: 0xdfeaef, roughness: 0.55, metalness: 0, transparent: true, opacity: 0.36, depthWrite: false, side: T.DoubleSide, envMapIntensity: 0.8 });
  M.crystal = physical({ color: 0xf6fbff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.38, depthWrite: false, side: T.DoubleSide, envMapIntensity: 1.8, clearcoat: 1, clearcoatRoughness: 0.02 });
  M.crystalWarm = physical({ color: 0xffe1ae, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.52, depthWrite: false, side: T.DoubleSide, envMapIntensity: 1.6 });
  M.bottleGreen = physical({ color: 0x143420, roughness: 0.14, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.25 });
  M.bottleBrown = physical({ color: 0x4a2a15, roughness: 0.18, metalness: 0.1, clearcoat: 0.9, envMapIntensity: 1.15 });
  M.champagne = physical({ color: 0xf2cb6e, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.74, depthWrite: false, envMapIntensity: 1.2, emissive: 0x3d2a05, emissiveIntensity: 0.2 });
  M.champagneFoam = standard({ color: 0xfff1ce, roughness: 0.65, emissive: 0x4a3b1c, emissiveIntensity: 0.25 });
  M.brine = physical({ color: 0xb7a05a, roughness: 0.12, transparent: true, opacity: 0.42, depthWrite: false, envMapIntensity: 0.9 });
  M.water = physical({ color: 0xd4e5e8, roughness: 0.04, transparent: true, opacity: 0.3, depthWrite: false, envMapIntensity: 1.3 });
  M.milk = standard({ color: 0xf3eedf, roughness: 0.5 });
  M.wax = standard({ color: 0xf0e2c3, roughness: 0.6, emissive: 0x3a250d, emissiveIntensity: 0.12 });

  // ----- Бумага, картон, пластик ---------------------------------------
  M.paper = standard({ color: 0xebdfc8, roughness: 0.95, side: T.DoubleSide });
  M.paperAged = standard({ color: 0xd9c6a4, roughness: 0.96, side: T.DoubleSide });
  M.paperWhite = standard({ color: 0xf5f0e5, roughness: 0.9, side: T.DoubleSide });
  M.cardboard = standard({ color: 0xb08b5d, roughness: 0.94 });
  M.cardboardDark = standard({ color: 0x88663f, roughness: 0.95 });
  M.blackPlastic = standard({ color: 0x141416, roughness: 0.42, metalness: 0.05 });
  M.darkPlastic = standard({ color: 0x23252a, roughness: 0.5 });
  M.whitePlastic = standard({ color: 0xeeeae0, roughness: 0.46 });
  M.redPlastic = standard({ color: 0xa93127, roughness: 0.46 });
  M.greenPlastic = standard({ color: 0x2f5e45, roughness: 0.46 });
  M.rubber = standard({ color: 0x17181a, roughness: 0.88 });
  M.cork = standard({ color: 0xc29a64, roughness: 0.92 });
  M.foam = standard({ color: 0xf4ecd9, roughness: 0.97 });

  // ----- Ткань, кожа, мягкие поверхности --------------------------------
  M.redCloth = standard({ color: 0x8f2a24, roughness: 0.95 });
  M.creamCloth = standard({ color: 0xe7d6b8, roughness: 0.96 });
  M.greenCloth = standard({ color: 0x35503f, roughness: 0.96 });
  M.linen = standard({ color: 0xd8c5a3, roughness: 0.97 });
  M.blueCloth = standard({ color: 0x354c61, roughness: 0.96 });
  M.velvetGreen = physical({ color: 0x405f49, roughness: 0.94, sheen: 1, sheenRoughness: 0.58, sheenColor: 0x95ad8b });
  M.velvetWine = physical({ color: 0x6d2827, roughness: 0.95, sheen: 0.9, sheenRoughness: 0.6, sheenColor: 0xc48d76 });
  M.velvetCream = physical({ color: 0xcdbb9b, roughness: 0.96, sheen: 0.8, sheenRoughness: 0.65, sheenColor: 0xf4e7cf });
  M.knit = standard({ color: 0xd9cbb1, roughness: 1 });
  M.leather = standard({ color: 0x54331f, roughness: 0.64 });
  M.rope = standard({ color: 0xb79966, roughness: 0.96 });
  M.twine = standard({ color: 0xcab38a, roughness: 0.96 });
  M.wicker = standard({ color: 0xb58b58, roughness: 0.9 });
  M.felt = standard({ color: 0x3c5c47, roughness: 1 });
  M.snow = standard({ color: 0xe9f1f6, roughness: 0.92, metalness: 0 });
  M.snowBlue = standard({ color: 0xc3d6e4, roughness: 0.94 });

  // ----- Зелень (ёлка, растения) ----------------------------------------
  M.pineDark = standard({ color: 0x163326, roughness: 0.9 });
  M.pineMid = standard({ color: 0x224a34, roughness: 0.88 });
  M.pineLight = standard({ color: 0x356143, roughness: 0.86 });
  M.pineBright = standard({ color: 0x487956, roughness: 0.84 });
  M.leaf = standard({ color: 0x416a3c, roughness: 0.82 });
  M.leafDark = standard({ color: 0x2a4d2f, roughness: 0.85 });
  M.moss = standard({ color: 0x6b7a45, roughness: 0.95 });
  M.orange = standard({ color: 0xe07a22, roughness: 0.56 });
  M.orangeDark = standard({ color: 0xbb5a17, roughness: 0.62 });
  M.cucumber = standard({ color: 0x557f32, roughness: 0.6 });
  M.tomato = standard({ color: 0xbd3323, roughness: 0.42 });
  M.mushroom = standard({ color: 0xa8865c, roughness: 0.85 });
  M.herb = standard({ color: 0x507b3f, roughness: 0.85 });

  return M;
}

export default { createMaterials, standard, physical, variant };
