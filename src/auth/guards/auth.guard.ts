import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { envs } from 'src/config';
import { JwtPayload } from '../interfaces';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const token = this.extractTokenFromHeader(request);

    if (!token) {
      throw new UnauthorizedException('Token not found');
    }

    try {
      const { sub, iat, exp, ...user } = this.jwtService.verify<
        JwtPayload & { sub: string; iat: number; exp: number }
      >(token, { secret: envs.jwtSecret });

      // Re-sign to refresh token
      const newToken = this.jwtService.sign(user as JwtPayload, {
        secret: envs.jwtSecret,
      });

      request['user'] = user;
      request['token'] = newToken;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    return true;
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }
}
