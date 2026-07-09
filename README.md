# Stick Fight Party

A multiplayer stickman battle arena game with gun-based combat system. Players can create rooms on PC and join via mobile devices for real-time battles.

![Stick Fight Party Banner](https://trae-api-cn.mchost.guru/api/ide/v1/text_to_image?prompt=stickman%20battle%20arena%20game%20with%20guns%20and%20explosions%20vector%20art%20flat%20style&image_size=landscape_16_9)

## 🎮 Game Features

### Core Gameplay
- **6 Unique Guns**: Pistol, SMG, Shotgun, Assault Rifle, Sniper, Grenade Launcher
- **4 Firing Modes**: Semi-auto, Full-auto, Pump-action, Bolt-action
- **Ammo System**: Magazine capacity, reload mechanics, ammo display
- **Health System**: 100 HP per player, respawn after death, damage statistics
- **Skin System**: Character colors and decorative accessories

### Technical Highlights
- **Server-Authoritative Combat**: All damage calculations on server for fairness
- **Client-Side Rendering**: All visual effects on client for performance
- **Real-Time Multiplayer**: WebSocket-based communication, <50ms latency
- **Mobile Controller**: Virtual joystick + action buttons
- **PC Host Architecture**: PC acts as room host, mobile devices as players

### Visual Style
- Minimalist flat solid-color art style
- Stickman characters with segmented body parts
- Vector-drawn guns with distinct visual features
- Particle effects for hits and explosions
- Consistent color palette across all elements

## 🚀 Tech Stack

### Frontend
- **React 18**: UI framework
- **PixiJS v8**: WebGL/Canvas 2D rendering engine
- **Matter.js**: Physics engine (for grenade trajectory)
- **TypeScript**: Type-safe development

### Backend
- **Node.js**: Server runtime
- **Koa**: Web framework
- **Socket.IO**: WebSocket communication
- **Bun**: Alternative runtime (for PC host game logic)

### Infrastructure
- **PM2**: Process management
- **Nginx**: Reverse proxy with SSL
- **Ubuntu Server**: Production environment

## 📦 Project Structure

```
stick-fight-party/
├── pc-client/          # PC端（房主端）
│   ├── src/
│   │   ├── pages/      # 页面组件（Lobby, Room, Game）
│   │   ├── game/       # 游戏引擎（GameEngine, Renderer, MapGenerator）
│   │   ├── network/    # 网络通信（Socket.IO）
│   │   └── store/      # 状态管理（Zustand）
│   └── public/         # 静态资源
│
├── mobile-client/      # 移动端（玩家端）
│   ├── src/
│   │   ├── pages/      # 页面组件（Lobby, Room, Game）
│   │   ├── components/ # UI组件（虚拟摇杆，按钮）
│   │   └── store/      # 状态管理
│   └── public/
│
├── server/             # 中转服务器
│   ├── src/
│   │   ├── index.ts    # 主入口（Socket.IO服务器）
│   │   └── security.ts # 安全验证（消息频率限制）
│   └── public/         # 前端静态文件
│
├── shared/             # 共享代码
│   ├── types.ts        # 类型定义（玩家、武器、游戏状态）
│   ├── gun-config.ts   # 武器配置（6款枪械参数）
│   ├── skin-config.ts  # 皮肤配置
│   ├── stickman-config.ts # 火柴人配置
│   └── weapon-attack-config.ts # 武器攻击配置
│
└── README.md           # 本文档
```

## 🔧 Installation & Setup

### Prerequisites
- Node.js >= 16.x
- npm or yarn
- Git

### Local Development Setup

#### 1. Clone the repository
```bash
git clone https://github.com/beliver7587/stick-fight-party.git
cd stick-fight-party
```

#### 2. Install dependencies
```bash
# Install root dependencies
npm install

# Install shared dependencies
cd shared && npm install

# Install server dependencies
cd ../server && npm install

# Install PC client dependencies
cd ../pc-client && npm install

# Install mobile client dependencies
cd ../mobile-client && npm install
```

#### 3. Build shared types
```bash
cd shared
npm run build
```

#### 4. Start development servers
```bash
# Start server (from server directory)
npm run dev
# Server runs on http://localhost:3000

# Start PC client (from pc-client directory)
npm run dev
# PC client runs on http://localhost:5173

# Start mobile client (from mobile-client directory)
npm run dev
# Mobile client runs on http://localhost:5174
```

#### 5. Access the game
- Open PC client: http://localhost:5173
- Create a room
- Open mobile client: http://localhost:5174 (on another device/browser)
- Enter room code to join
- If you don't want to deploy it yourself, I've already deployed it for you. You can play by visiting the following URL.
- pc：https://wy2398.icu/pc/
- mobile：https://wy2398.icu/m/

## 🎯 How to Play

### PC Host (Room Creator)
1. Open PC client URL
2. Enter nickname and click "Create Room"
3. A room code will be displayed (e.g., "30488")
4. Share the room code + mobile URL with friends
5. Wait for players to join
6. Select character color and skin
7. Click "Start Game" when ready

### Mobile Player
1. Open mobile client URL
2. Enter nickname and room code
3. Click "Join Room"
4. Select character color
5. Wait for host to start game

### Controls

#### PC Host
- **Movement**: WASD or Arrow keys
- **Jump**: Space
- **Attack**: Mouse click (or J key)
- **Drop Down**: S key (while standing on platform)
- **Reload**: R key

#### Mobile Player
- **Movement**: Left joystick (360°)
- **Jump**: Right jump button
- **Attack**: Right attack button

### Game Rules
- **Objective**: Kill opponents to earn points
- **Duration**: 5 minutes
- **Winning**: Highest kill count wins
- **Respawn**: After death, respawn with invincibility
- **Weapons**: 6 guns spawn randomly on platforms
- **Ammo**: Each gun has magazine capacity, reload when empty

## 📊 Performance

- **Server Load**: Supports 10 players on 2-core 2GB server
- **Latency**: < 50ms with WebSocket
- **Frame Rate**: Stable 60 FPS on mid-range devices
- **Memory**: ~70MB per server process

## 🔐 Security Features

- **Message Rate Limiting**: 50 msgs/sec for player_input, 30 msgs/sec for others
- **Input Validation**: All messages validated before processing
- **Session Management**: Automatic disconnect handling
- **Host Authority**: Only PC host can start game
- **IP-based Throttling**: Prevent spam attacks

## 🎨 Visual Design Principles

1. **Minimalist Flat Style**: Solid colors, no gradients or textures
2. **Stickman Characters**: Simple shapes, segmented body parts
3. **Distinct Gun Features**: Each gun has unique visual identity
4. **Consistent Palette**: Unified color scheme across all elements
5. **Performance First**: Particle effects limited to prevent frame drops

## 🛠️ Configuration

All game parameters are configurable constants:
- **Weapon Stats**: Damage, ammo, reload time, recoil (see `shared/gun-config.ts`)
- **Health System**: Max HP, respawn delay (see `shared/health-config.ts`)
- **Movement**: Speed, acceleration, friction (see `shared/types.ts`)
- **Skin Colors**: Free and paid skin definitions (see `shared/skin-config.ts`)

## 📝 License

MIT License - See [LICENSE](LICENSE) file for details.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

### Development Guidelines
- Follow TypeScript best practices
- Maintain server-authoritative architecture for combat logic
- Keep client-side rendering for visual effects
- Document all new features in README
- Test with 10+ players before deployment

## 📧 Contact

For questions or suggestions, please open a GitHub Issue.

---

**Note**: This is an open-source project for educational purposes. Production deployment requires proper server configuration, domain setup, and SSL certificates (not included in this repository).
