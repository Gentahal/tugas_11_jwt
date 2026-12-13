import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiModule } from './ai/ai.module';
import { AuthModule } from './auth/auth.module';
import { TasksModule } from './tasks/tasks.module';
import { UsersModule } from './users/users.module';
import { User } from './users/entities/user.entity';
import { Task } from './tasks/entities/task.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Keamanan Dasar 2: Rate Limiting global & khusus endpoint login
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60000, // 60 detik
        limit: 60, // maksimal 60 request per menit secara umum
      },
    ]),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get<string>('DB_HOST', 'localhost'),
        port: config.get<number>('DB_PORT', 5432),
        username: config.get<string>('DB_USERNAME', 'postgres'),
        password: config.get<string>('DB_PASSWORD', 'postgres_password'),
        database: config.get<string>('DB_NAME', 'tugas_pekan11_db'),
        entities: [User, Task],
        synchronize: true, // Otomatis membuat tabel di PostgreSQL untuk development
      }),
    }),
    UsersModule,
    AuthModule,
    TasksModule,
    AiModule,
  ],
})
export class AppModule {}
