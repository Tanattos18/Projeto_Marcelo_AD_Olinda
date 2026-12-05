import { Body, Controller, Get, HttpCode, Module, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, IsString, MinLength } from 'class-validator';
import { Public, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { AuthService, MailService } from './auth.service';

export const SENHA_MIN = 8;

class LoginDto {
  @IsEmail() email: string;
  @IsString() senha: string;
}
class RefreshDto {
  @IsString() refreshToken: string;
}
class EsqueciSenhaDto {
  @IsEmail() email: string;
}
class RedefinirSenhaDto {
  @IsString() token: string;
  @IsString() @MinLength(SENHA_MIN) novaSenha: string;
}

/** Limite mais apertado nas rotas abertas, contra força bruta. */
const LIMITE_PUBLICO = { default: { limit: 10, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle(LIMITE_PUBLICO)
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto.email, dto.senha);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Body() dto: RefreshDto) {
    return this.auth.logout(dto.refreshToken);
  }

  @Public()
  @Throttle(LIMITE_PUBLICO)
  @Post('esqueci-senha')
  @HttpCode(204)
  esqueciSenha(@Body() dto: EsqueciSenhaDto) {
    return this.auth.esqueciSenha(dto.email);
  }

  @Public()
  @Throttle(LIMITE_PUBLICO)
  @Post('redefinir-senha')
  @HttpCode(204)
  redefinirSenha(@Body() dto: RedefinirSenhaDto) {
    return this.auth.redefinirSenha(dto.token, dto.novaSenha);
  }

  @Get('me')
  me(@UsuarioAtual() u: UsuarioJwt) {
    return this.auth.me(u.sub);
  }
}

@Module({ controllers: [AuthController], providers: [AuthService, MailService] })
export class AuthModule {}
