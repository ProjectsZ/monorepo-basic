import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';

import { LoginUserDto, RegisterUserDto } from './dto';
import { JwtPayload } from './interfaces';
import { envs } from 'src/config';

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger('AuthService');
  private readonly prisma = new PrismaClient();

  constructor(private readonly jwtService: JwtService) {}

  async onModuleInit() {
    await this.prisma.$connect();
    this.logger.log('Database connected (Auth)');
  }

  private async signJWT(payload: JwtPayload): Promise<string> {
    return this.jwtService.sign(payload);
  }

  async verifyToken(token: string) {
    try {
      const { sub, iat, exp, ...user } = this.jwtService.verify<
        JwtPayload & { sub: string; iat: number; exp: number }
      >(token, {
        secret: envs.jwtSecret,
      });

      return {
        user,
        token: await this.signJWT(user as JwtPayload),
      };
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
  }

  async registerUser(registerUserDto: RegisterUserDto) {
    const { email, name, password } = registerUserDto;

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new BadRequestException('User already exists');
    }

    const newUser = await this.prisma.user.create({
      data: {
        email,
        name,
        password: bcrypt.hashSync(password, 10),
      },
    });

    const { password: _pw, ...rest } = newUser;

    return {
      user: rest,
      token: await this.signJWT({ id: rest.id, email: rest.email, name: rest.name }),
    };
  }

  async loginUser(loginUserDto: LoginUserDto) {
    const { email, password } = loginUserDto;

    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user || !bcrypt.compareSync(password, user.password)) {
      throw new BadRequestException('User/Password not valid');
    }

    const { password: _pw, ...rest } = user;

    return {
      user: rest,
      token: await this.signJWT({ id: rest.id, email: rest.email, name: rest.name }),
    };
  }
}
