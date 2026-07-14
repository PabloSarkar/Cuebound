import Phaser from 'phaser';
import { H, W } from './config';
import { BootScene } from './scenes/BootScene';
import { DuelScene } from './scenes/DuelScene';
import { GameOverScene } from './scenes/GameOverScene';
import { MenuScene } from './scenes/MenuScene';
import { ShopScene } from './scenes/ShopScene';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#14121a',
  antialias: true,
  physics: {
    default: 'matter',
    matter: {
      gravity: { x: 0, y: 0 },
      positionIterations: 10,
      velocityIterations: 8
    }
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  scene: [BootScene, MenuScene, DuelScene, ShopScene, GameOverScene]
});
