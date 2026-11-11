import winston from 'winston'
import { config } from '../config/index.js'

const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  config.isDev
    ? winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
          const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : ''
          const stackStr = typeof stack === 'string' ? `\n${stack}` : ''
          return `${String(timestamp)} [${level}]: ${String(message)}${metaStr}${stackStr}`
        }),
      )
    : winston.format.json(),
)

export const logger = winston.createLogger({
  level: config.isTest ? 'silent' : config.isDev ? 'debug' : 'info',
  format: logFormat,
  defaultMeta: { service: 'vaultkeeper-backend' },
  transports: [new winston.transports.Console()],
})
