/**
 * PM2 进程配置 - 火柴人派对乱斗服务器
 * 使用 Bun 运行时，性能远超 Node.js
 *
 * 启动：pm2 start ecosystem.config.cjs
 * 重启：pm2 restart stick-fight-party
 * 日志：pm2 logs stick-fight-party
 * 监控：pm2 monit
 */
module.exports = {
  apps: [
    {
      name: 'stick-fight-party',
      script: '/root/.bun/bin/bun',
      args: 'run src/index.ts',
      interpreter: 'none',
      cwd: __dirname + '/server',
      instances: 1,
      autorestart: true,           // 崩溃自动重启
      watch: false,                // 生产环境不监听文件变化
      max_memory_restart: '512M',  // 内存超512M自动重启
      min_uptime: '10s',           // 最小运行时间（避免频繁重启）
      max_restarts: 10,            // 最大重启次数（1小时内）
      restart_delay: 1000,         // 重启延迟1秒

      // 环境变量
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        // 部署时改为你的域名（逗号分隔多个）
        ALLOWED_ORIGINS: '*',
      },

      // 日志配置
      error_file: './logs/error.log',
      out_file: './logs/out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      merge_logs: true,

      // 进程管理
      kill_timeout: 3000,          // 关闭超时时间
      wait_ready: true,            // 等待应用ready信号
      listen_timeout: 3000,        // 监听超时时间

      // 健康检查（需要配合PM2 Plus监控）
      // cron_restart: '0 3 * * *',  // 每天3点自动重启（可选）
    },
  ],
};
