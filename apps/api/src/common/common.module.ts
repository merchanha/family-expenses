import { Global, Module } from '@nestjs/common';
import { Clock, SystemClock } from './clock';
import { MailService } from './mail/mail.service';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';
import { ConsoleMailService } from './mail/console-mail.service';
import { AppsScriptMailService } from './mail/apps-script-mail.service';

/** Cross-cutting ports available to every feature module. */
@Global()
@Module({
  providers: [
    { provide: Clock, useClass: SystemClock },
    // MAIL_TRANSPORT (P9): console in dev/tests, the Apps Script relay in production.
    {
      provide: MailService,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): MailService =>
        config.get('MAIL_TRANSPORT', { infer: true }) === 'apps-script'
          ? new AppsScriptMailService(config)
          : new ConsoleMailService(config),
    },
  ],
  exports: [Clock, MailService],
})
export class CommonModule {}
