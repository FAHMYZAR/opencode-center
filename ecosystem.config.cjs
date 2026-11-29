module.exports = {
 apps: [
  {
   name: 'opencode-center',
   script: 'node_modules/.bin/next',
   args: 'start -H 0.0.0.0 -p 3000',
   cwd: '/root/opencode-center',
   instances: 1,
   exec_mode: 'fork',
   autorestart: true,
   max_memory_restart: '500M',
   env: { NODE_ENV: 'production' },
   out_file: '/var/log/opencode-center/out.log',
   error_file: '/var/log/opencode-center/error.log',
  }
 ]
}
