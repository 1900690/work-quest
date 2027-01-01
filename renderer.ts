import { BIOMES, getAllyById, getEquipById } from './data.ts';
import { getEnemySprite, getHeroSprite } from './sprites.ts';
import type {
  ActiveEnemy,
  CoinDrop,
  FloatingText,
  GameSave,
  Particle,
  Projectile,
  SkillEffect,
} from './types.ts';

export const CANVAS_W = 480;
export const CANVAS_H = 200;
export const GROUND_Y = 152;
export const HERO_X = 148;

export interface RenderSceneState {
  save: GameSave;
  heroHp: number;
  heroMaxHp: number;
  scrollX: number;
  heroAnimTime: number;
  heroSlashTimer: number;
  heroHitFlash: number;
  hasteTimer: number;
  bossTimerLeft: number | null;
  bossTimerMax: number;
  enemies: ActiveEnemy[];
  projectiles: Projectile[];
  particles: Particle[];
  coins: CoinDrop[];
  floatingTexts: FloatingText[];
  skillEffects: SkillEffect[];
  shakeTimer: number;
  shakeStrength: number;
  bannerText: string | null;
  bannerColor: string;
  bannerTimer: number;
}

interface AmbientMote {
  x: number;
  y: number;
  speed: number;
  size: number;
  phase: number;
}

export class PixelRenderer {
  private ctx: CanvasRenderingContext2D;
  private motes: AmbientMote[] = [];

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    this.ctx = ctx;

    for (let i = 0; i < 28; i++) {
      this.motes.push({
        x: Math.random() * CANVAS_W,
        y: Math.random() * (GROUND_Y - 8),
        speed: 8 + Math.random() * 18,
        size: Math.random() > 0.7 ? 2 : 1,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  render(scene: RenderSceneState, dt: number): void {
    const ctx = this.ctx;
    const biome = BIOMES[scene.save.dungeon.biome];

    ctx.save();
    if (scene.shakeTimer > 0) {
      const sx = (Math.random() - 0.5) * scene.shakeStrength * 2;
      const sy = (Math.random() - 0.5) * scene.shakeStrength * 2;
      ctx.translate(Math.round(sx), Math.round(sy));
    }

    // 1. Sky gradient (banded pixel sky feel)
    const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    skyGrad.addColorStop(0, biome.skyTop);
    skyGrad.addColorStop(1, biome.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);

    // 2. Sun or Moon
    ctx.fillStyle = biome.sunColor;
    const sunX = 376;
    const sunY = 38;
    ctx.fillRect(sunX - 10, sunY - 10, 20, 20);
    ctx.fillRect(sunX - 14, sunY - 6, 28, 12);
    ctx.fillRect(sunX - 6, sunY - 14, 12, 28);
    if (biome.id === 'spire') {
      // Crescent cutout
      ctx.fillStyle = biome.skyTop;
      ctx.fillRect(sunX - 4, sunY - 12, 16, 16);
      // Twinkling pixel stars
      for (let i = 0; i < 20; i++) {
        const stX = (i * 53 + 17) % CANVAS_W;
        const stY = (i * 29 + 11) % 72;
        const blink = Math.sin(scene.heroAnimTime * 2.5 + i) > -0.2;
        if (blink) {
          ctx.fillStyle = i % 3 === 0 ? '#fff3b0' : '#dceef5';
          ctx.fillRect(stX, stY, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
        }
      }
    }

    // 3. Pixel clouds (slow parallax)
    ctx.fillStyle = biome.cloudColor;
    for (let i = 0; i < 5; i++) {
      const cx = Math.floor((((i * 124) - scene.scrollX * 0.12) % (CANVAS_W + 80) + (CANVAS_W + 80)) % (CANVAS_W + 80)) - 40;
      const cy = 22 + (i % 3) * 16;
      ctx.fillRect(cx + 8, cy, 24, 6);
      ctx.fillRect(cx, cy + 4, 42, 6);
      ctx.fillRect(cx + 6, cy + 9, 30, 3);
    }

    // 4. Far mountains / peaks
    this.drawMountainLayer(biome.farHill, scene.scrollX * 0.22, GROUND_Y - 34, 68, 28);
    // 5. Mid hills
    this.drawMountainLayer(biome.midHill, scene.scrollX * 0.45, GROUND_Y - 18, 48, 18);

    // 6. Midground pixel landmarks (trees / ruins / ice crystals / obsidian spires / towers)
    this.drawLandmarks(biome.id, biome.stoneColor, biome.accentColor, scene.scrollX * 0.72);

    // 7. Ambient particles
    this.drawAmbientMotes(biome.particleType, biome.accentColor, scene.heroAnimTime, dt);

    // 8. Ground road (scrolling crisp tiles!)
    ctx.fillStyle = biome.groundTop;
    ctx.fillRect(0, GROUND_Y, CANVAS_W, 9);
    ctx.fillStyle = biome.groundMid;
    ctx.fillRect(0, GROUND_Y + 9, CANVAS_W, 18);
    ctx.fillStyle = biome.groundDark;
    ctx.fillRect(0, GROUND_Y + 27, CANVAS_W, CANVAS_H - GROUND_Y - 27);

    // Road cobble & grass tufts
    const tileW = 24;
    const offset = Math.floor(scene.scrollX) % tileW;
    for (let tx = -tileW; tx < CANVAS_W + tileW; tx += tileW) {
      const px = tx - offset;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(px + 2, GROUND_Y + 1, 8, 2);
      ctx.fillStyle = biome.groundDark;
      ctx.fillRect(px, GROUND_Y + 9, 2, 2);
      ctx.fillStyle = biome.stoneColor;
      ctx.fillRect(px + 5, GROUND_Y + 12, 9, 4);
      ctx.fillRect(px + 16, GROUND_Y + 18, 6, 3);
      // Small pixel grass/pebble accent
      ctx.fillStyle = biome.accentColor;
      if (((Math.floor((tx + scene.scrollX) / tileW)) & 3) === 0 && biome.id === 'meadow') {
        ctx.fillRect(px + 12, GROUND_Y - 2, 2, 2);
        ctx.fillRect(px + 13, GROUND_Y - 3, 2, 1);
      }
    }

    // 9. Skill ground aura behind hero
    if (scene.hasteTimer > 0) {
      ctx.fillStyle = 'rgba(245, 200, 75, 0.25)';
      const r = 18 + Math.sin(scene.heroAnimTime * 10) * 3;
      ctx.fillRect(HERO_X - r, GROUND_Y - 30, r * 2, 32);
    }

    // 10. Allies running behind/near hero
    const equippedAllies = scene.save.hero.equippedAllies;
    equippedAllies.forEach((allyId, slotIdx) => {
      if (!allyId) return;
      const def = getAllyById(allyId);
      if (!def) return;
      const ax = HERO_X - 32 - slotIdx * 28;
      const isFly = def.spriteKey === 'ally_fairy' || def.spriteKey === 'ally_owl';
      const bob = Math.round(Math.sin(scene.heroAnimTime * (isFly ? 7 : 10) + slotIdx * 1.6) * (isFly ? 4 : 2));
      const frame: 0 | 1 = Math.floor(scene.heroAnimTime * 4 + slotIdx) % 2 === 0 ? 0 : 1;
      const sprite = getEnemySprite(def.spriteKey, def.color, def.accent, frame);
      const scale = def.spriteKey === 'ally_golem' ? 1.85 : 1.55;
      const w = Math.round(sprite.width * scale);
      const h = Math.round(sprite.height * scale);
      const ay = isFly ? GROUND_Y - 32 - (slotIdx % 2) * 10 + bob : GROUND_Y - h + 2 + Math.min(0, bob);

      // Shadow
      ctx.fillStyle = 'rgba(20, 14, 10, 0.26)';
      ctx.fillRect(ax - w * 0.35, GROUND_Y - 1, Math.round(w * 0.7), 3);
      ctx.drawImage(sprite, Math.round(ax - w / 2), Math.round(ay), w, h);
    });

    // 11. Hero
    const weaponDef = getEquipById(scene.save.hero.equippedWeapon);
    const armorDef = getEquipById(scene.save.hero.equippedArmor);
    const heroFrame: 'a' | 'b' | 'slash' =
      scene.heroSlashTimer > 0
        ? 'slash'
        : Math.floor(scene.heroAnimTime * 7) % 2 === 0
          ? 'a'
          : 'b';
    const heroSprite = getHeroSprite(
      heroFrame,
      armorDef?.color ?? '#6b9468',
      weaponDef?.color ?? '#e8edf2',
      scene.save.dungeon.clearCount >= 1 ? '#e8b948' : '#c94a38',
    );
    const hs = 2.0;
    const hw = Math.round(heroSprite.width * hs);
    const hh = Math.round(heroSprite.height * hs);
    const heroBob = scene.heroSlashTimer > 0 ? 0 : Math.abs(Math.sin(scene.heroAnimTime * 7)) > 0.65 ? -2 : 0;

    // Hero shadow
    ctx.fillStyle = 'rgba(20, 14, 10, 0.3)';
    ctx.fillRect(HERO_X - 11, GROUND_Y - 1, 22, 4);

    if (scene.heroHitFlash > 0) {
      ctx.globalAlpha = 0.72;
    }
    ctx.drawImage(heroSprite, Math.round(HERO_X - hw / 2), Math.round(GROUND_Y - hh + 2 + heroBob), hw, hh);
    ctx.globalAlpha = 1;

    // Hero slash arc VFX
    if (scene.heroSlashTimer > 0) {
      ctx.fillStyle = weaponDef?.accent ?? '#fff4b8';
      ctx.fillRect(HERO_X + 18, GROUND_Y - 28, 6, 4);
      ctx.fillRect(HERO_X + 22, GROUND_Y - 24, 6, 12);
      ctx.fillRect(HERO_X + 18, GROUND_Y - 12, 6, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(HERO_X + 23, GROUND_Y - 22, 3, 10);
    }

    // 12. Enemies
    for (const enemy of scene.enemies) {
      const frame: 0 | 1 = Math.floor(scene.heroAnimTime * 4 + enemy.animOffset) % 2 === 0 ? 0 : 1;
      const sprite = getEnemySprite(enemy.spriteKey, enemy.tint, enemy.accent, frame);
      const w = Math.round(sprite.width * enemy.scale);
      const h = Math.round(sprite.height * enemy.scale);
      const bob = Math.round(Math.sin(scene.heroAnimTime * (enemy.isDemonKing ? 3.5 : 6) + enemy.animOffset) * 2);
      const ex = Math.round(enemy.x - w / 2);
      const ey = Math.round(enemy.y - h + 2 + bob);

      // Shadow
      ctx.fillStyle = 'rgba(20, 14, 10, 0.32)';
      ctx.fillRect(Math.round(enemy.x - w * 0.36), GROUND_Y - 1, Math.round(w * 0.72), enemy.isBoss ? 5 : 3);

      // Demon King aura
      if (enemy.isDemonKing) {
        ctx.fillStyle = 'rgba(255, 190, 65, 0.16)';
        const pulse = Math.sin(scene.heroAnimTime * 5) * 4;
        ctx.fillRect(ex - 4 - pulse, ey - 4 - pulse, w + 8 + pulse * 2, h + 8 + pulse * 2);
      }

      if (enemy.hitFlash > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.filter = 'brightness(2.5)';
        ctx.drawImage(sprite, ex, ey, w, h);
        ctx.restore();
      } else {
        ctx.drawImage(sprite, ex, ey, w, h);
      }

      // HP bar above non-boss enemies
      if (!enemy.isBoss && enemy.hp < enemy.maxHp) {
        const bw = 24;
        const bx = Math.round(enemy.x - bw / 2);
        const by = ey - 6;
        ctx.fillStyle = '#241b17';
        ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
        ctx.fillStyle = '#d94c3a';
        ctx.fillRect(bx, by, Math.max(0, Math.round((enemy.hp / enemy.maxHp) * bw)), 3);
      }
    }

    // 13. Gold coins bouncing on the road
    for (const c of scene.coins) {
      const cx = Math.round(c.x);
      const cy = Math.round(c.y);
      ctx.fillStyle = '#241b17';
      ctx.fillRect(cx - 3, cy - 3, 6, 6);
      ctx.fillStyle = '#f5be41';
      ctx.fillRect(cx - 2, cy - 2, 4, 4);
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(cx - 1, cy - 2, 2, 2);
    }

    // 14. Projectiles
    for (const p of scene.projectiles) {
      ctx.fillStyle = p.color;
      if (p.kind === 'arrow') {
        ctx.fillRect(Math.round(p.x - 5), Math.round(p.y), 10, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(p.x + 3), Math.round(p.y - 1), 3, 4);
      } else {
        ctx.fillRect(Math.round(p.x - p.size), Math.round(p.y - p.size), p.size * 2, p.size * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(p.x - 1), Math.round(p.y - 1), 2, 2);
      }
    }

    // 15. Skill effects
    this.drawSkillEffects(scene.skillEffects);

    // 16. Burst particles
    for (const pt of scene.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // 17. Hero miniature HP bar on canvas
    const hbw = 42;
    const hbx = HERO_X - hbw / 2;
    const hby = GROUND_Y + 6;
    ctx.fillStyle = '#241b17';
    ctx.fillRect(hbx - 1, hby - 1, hbw + 2, 6);
    ctx.fillStyle = '#47362e';
    ctx.fillRect(hbx, hby, hbw, 4);
    ctx.fillStyle = '#46b868';
    ctx.fillRect(hbx, hby, Math.max(0, Math.round((scene.heroHp / Math.max(1, scene.heroMaxHp)) * hbw)), 4);

    // 18. Boss top HP bar
    const boss = scene.enemies.find((e) => e.isBoss);
    if (boss) {
      const bw = 240;
      const bx = Math.round((CANVAS_W - bw) / 2);
      const by = 14;
      ctx.fillStyle = 'rgba(36, 27, 23, 0.88)';
      ctx.fillRect(bx - 4, by - 4, bw + 8, 22);
      ctx.strokeStyle = boss.isDemonKing ? '#f5be41' : '#d48155';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx - 3, by - 3, bw + 6, 20);

      ctx.fillStyle = '#4a2a24';
      ctx.fillRect(bx, by + 8, bw, 7);
      const pct = Math.max(0, boss.hp / Math.max(1, boss.maxHp));
      ctx.fillStyle = boss.isDemonKing ? '#e6a82e' : '#d94c3a';
      ctx.fillRect(bx, by + 8, Math.round(bw * pct), 7);

      ctx.font = 'bold 9px "DotGothic16", monospace';
      ctx.fillStyle = '#fff5e0';
      ctx.textAlign = 'left';
      ctx.fillText(boss.isDemonKing ? `👑 ${boss.name}` : `★ ${boss.name}`, bx + 2, by + 5);

      if (scene.bossTimerLeft !== null) {
        ctx.textAlign = 'right';
        ctx.fillStyle = scene.bossTimerLeft < 8 ? '#ff8b7a' : '#ffe8a3';
        ctx.fillText(`${Math.ceil(scene.bossTimerLeft)}s`, bx + bw - 2, by + 5);
      }
    }

    // 19. Floating pixel damage numbers
    for (const ft of scene.floatingTexts) {
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 2.2);
      ctx.globalAlpha = alpha;
      ctx.font = `bold ${Math.round(10 * ft.scale)}px "DotGothic16", monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#241b17';
      ctx.fillText(ft.text, Math.round(ft.x) + 1, Math.round(ft.y) + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
    }
    ctx.globalAlpha = 1;

    // 20. Center banner (Wave / Defeat / Farm / Demon King Clear!)
    if (scene.bannerText && scene.bannerTimer > 0) {
      const alpha = Math.min(1, scene.bannerTimer * 1.5);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(36, 27, 23, 0.86)';
      ctx.fillRect(60, 62, CANVAS_W - 120, 30);
      ctx.strokeStyle = scene.bannerColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(61, 63, CANVAS_W - 122, 28);
      ctx.font = 'bold 13px "DotGothic16", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = scene.bannerColor;
      ctx.fillText(scene.bannerText, CANVAS_W / 2, 81);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private drawMountainLayer(
    color: string,
    offsetX: number,
    baseY: number,
    period: number,
    height: number,
  ): void {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    const shift = ((offsetX % period) + period) % period;
    for (let x = -period; x < CANVAS_W + period; x += period) {
      const sx = Math.round(x - shift);
      ctx.fillRect(sx, baseY, period, GROUND_Y - baseY);
      ctx.fillRect(sx + 8, baseY - height * 0.4, period - 16, height * 0.4 + 2);
      ctx.fillRect(sx + 18, baseY - height * 0.78, period - 36, height * 0.45);
      ctx.fillRect(sx + Math.floor(period / 2) - 5, baseY - height, 10, height * 0.35);
    }
  }

  private drawLandmarks(biomeId: string, stone: string, accent: string, offsetX: number): void {
    const ctx = this.ctx;
    const spacing = 92;
    const shift = ((offsetX % spacing) + spacing) % spacing;

    for (let x = -spacing; x < CANVAS_W + spacing; x += spacing) {
      const lx = Math.round(x - shift);
      if (biomeId === 'meadow') {
        // Pine tree
        ctx.fillStyle = '#5b3f28';
        ctx.fillRect(lx + 11, GROUND_Y - 12, 6, 12);
        ctx.fillStyle = '#2d6139';
        ctx.fillRect(lx + 2, GROUND_Y - 22, 24, 10);
        ctx.fillRect(lx + 5, GROUND_Y - 32, 18, 11);
        ctx.fillRect(lx + 9, GROUND_Y - 40, 10, 9);
        ctx.fillStyle = '#478a52';
        ctx.fillRect(lx + 6, GROUND_Y - 30, 8, 6);
        ctx.fillRect(lx + 10, GROUND_Y - 38, 5, 5);
      } else if (biomeId === 'ruins') {
        // Broken stone pillar
        ctx.fillStyle = stone;
        ctx.fillRect(lx + 6, GROUND_Y - 34, 12, 34);
        ctx.fillRect(lx + 3, GROUND_Y - 38, 18, 5);
        ctx.fillStyle = '#87694b';
        ctx.fillRect(lx + 14, GROUND_Y - 34, 4, 34);
      } else if (biomeId === 'frost') {
        // Ice crystal
        ctx.fillStyle = accent;
        ctx.fillRect(lx + 8, GROUND_Y - 28, 8, 28);
        ctx.fillRect(lx + 10, GROUND_Y - 36, 4, 10);
        ctx.fillStyle = '#dff5ff';
        ctx.fillRect(lx + 9, GROUND_Y - 26, 3, 20);
      } else if (biomeId === 'ember') {
        // Obsidian rock spire + glowing crack
        ctx.fillStyle = '#2d1c19';
        ctx.fillRect(lx + 6, GROUND_Y - 30, 14, 30);
        ctx.fillRect(lx + 10, GROUND_Y - 42, 6, 14);
        ctx.fillStyle = '#ff7b36';
        ctx.fillRect(lx + 12, GROUND_Y - 22, 2, 14);
      } else {
        // Castle battlement pillar
        ctx.fillStyle = stone;
        ctx.fillRect(lx + 6, GROUND_Y - 38, 16, 38);
        ctx.fillRect(lx + 4, GROUND_Y - 42, 5, 5);
        ctx.fillRect(lx + 19, GROUND_Y - 42, 5, 5);
        ctx.fillStyle = accent;
        ctx.fillRect(lx + 12, GROUND_Y - 26, 4, 8);
      }
    }
  }

  private drawAmbientMotes(type: string, accent: string, time: number, dt: number): void {
    const ctx = this.ctx;
    for (const m of this.motes) {
      if (type === 'ember') {
        m.y -= m.speed * dt;
        m.x += Math.sin(time * 2 + m.phase) * 10 * dt;
        if (m.y < 0) {
          m.y = GROUND_Y - 2;
          m.x = Math.random() * CANVAS_W;
        }
        ctx.fillStyle = Math.sin(time * 8 + m.phase) > 0 ? '#ffbe4d' : '#ff6b35';
      } else if (type === 'snow') {
        m.y += m.speed * 0.7 * dt;
        m.x -= 12 * dt;
        if (m.y > GROUND_Y) {
          m.y = 0;
          m.x = Math.random() * CANVAS_W;
        }
        if (m.x < 0) m.x = CANVAS_W;
        ctx.fillStyle = '#ffffff';
      } else if (type === 'star') {
        m.x -= 4 * dt;
        if (m.x < 0) m.x = CANVAS_W;
        ctx.fillStyle = Math.sin(time * 3 + m.phase) > 0 ? '#ffe594' : '#9ee0ff';
      } else {
        m.x -= m.speed * 0.8 * dt;
        m.y += Math.sin(time * 2 + m.phase) * 6 * dt;
        if (m.x < 0) m.x = CANVAS_W;
        ctx.fillStyle = type === 'pollen' ? '#fff7bd' : accent;
      }
      ctx.globalAlpha = 0.65;
      ctx.fillRect(Math.round(m.x), Math.round(m.y), m.size, m.size);
    }
    ctx.globalAlpha = 1;
  }

  private drawSkillEffects(effects: SkillEffect[]): void {
    const ctx = this.ctx;
    for (const ef of effects) {
      const p = 1 - ef.life / ef.maxLife;
      const alpha = Math.max(0, 1 - p);
      ctx.save();
      ctx.globalAlpha = alpha;

      if (ef.kind === 'lightning') {
        ctx.fillStyle = ef.accent;
        ctx.fillRect(ef.x - 9, 0, 18, GROUND_Y);
        ctx.fillStyle = ef.color;
        ctx.fillRect(ef.x - 5, 0, 10, GROUND_Y);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ef.x - 2, 0, 4, GROUND_Y);
      } else if (ef.kind === 'meteor') {
        const my = -20 + p * (GROUND_Y + 10);
        const mx = ef.x - 40 + p * 40;
        ctx.fillStyle = ef.color;
        ctx.fillRect(mx - 16, my - 16, 32, 32);
        ctx.fillStyle = ef.accent;
        ctx.fillRect(mx - 10, my - 10, 20, 20);
        if (p > 0.65) {
          ctx.fillStyle = 'rgba(255, 200, 90, 0.45)';
          ctx.fillRect(ef.x - 65, GROUND_Y - 36, 130, 38);
        }
      } else if (ef.kind === 'fireball') {
        const r = 12 + p * 26;
        ctx.fillStyle = ef.color;
        ctx.fillRect(ef.x - r, ef.y - r, r * 2, r * 2);
        ctx.fillStyle = ef.accent;
        ctx.fillRect(ef.x - r * 0.55, ef.y - r * 0.55, r * 1.1, r * 1.1);
      } else if (ef.kind === 'ice') {
        for (let i = 0; i < 4; i++) {
          const ix = ef.x - 36 + i * 24;
          const iy = -16 + p * (GROUND_Y + 12) - i * 10;
          ctx.fillStyle = ef.color;
          ctx.fillRect(ix - 3, iy, 6, 26);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(ix - 1, iy, 2, 24);
        }
      } else if (ef.kind === 'holy') {
        ctx.fillStyle = ef.accent;
        ctx.fillRect(ef.x - 32, 0, 64, GROUND_Y);
        ctx.fillStyle = ef.color;
        ctx.fillRect(ef.x - 16, 0, 32, GROUND_Y);
      } else if (ef.kind === 'heal') {
        ctx.fillStyle = ef.color;
        for (let i = 0; i < 6; i++) {
          const hx = HERO_X - 20 + i * 8;
          const hy = GROUND_Y - 8 - p * 42 - (i % 2) * 10;
          ctx.fillRect(hx - 1, hy - 3, 2, 6);
          ctx.fillRect(hx - 3, hy - 1, 6, 2);
        }
      } else if (ef.kind === 'whirlwind') {
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 3;
        ctx.strokeRect(HERO_X + 8 - p * 20, GROUND_Y - 34, 84 + p * 40, 32);
      } else {
        ctx.fillStyle = ef.accent;
        ctx.fillRect(ef.x - 6, ef.y - 24, 12, 36);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ef.x - 2, ef.y - 26, 4, 40);
      }

      ctx.restore();
    }
  }
}
