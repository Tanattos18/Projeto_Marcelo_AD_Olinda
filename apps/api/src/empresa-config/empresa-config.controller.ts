import { Body, Controller, Get, Module, Put } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsEmail, IsOptional, IsString, Length, Matches, ValidateNested } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';

class EnderecoDto {
  @IsString() logradouro: string;
  @IsString() numero: string;
  @IsOptional() @IsString() complemento?: string;
  @IsString() bairro: string;
  @IsString() cidade: string;
  @IsString() @Length(2, 2) uf: string;
  @Matches(/^\d{8}$/, { message: 'cep deve ter 8 dígitos' }) cep: string;
}

class EmpresaConfigDto {
  @IsString() razaoSocial: string;
  @IsString() nomeFantasia: string;
  @Matches(/^\d{14}$/, { message: 'cnpj deve ter 14 dígitos' }) cnpj: string;
  @IsOptional() @IsString() inscricaoMunicipal?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() telefone?: string;
  @ValidateNested() @Type(() => EnderecoDto) enderecoJson: EnderecoDto;
}

@Controller('empresa-config')
export class EmpresaConfigController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Qualquer usuário autenticado lê (nome/logo aparecem no layout). */
  @Get()
  obter() {
    return this.prisma.empresaConfig.findUniqueOrThrow({ where: { id: 1 } });
  }

  @Roles('admin')
  @Put()
  salvar(@Body() dto: EmpresaConfigDto, @UsuarioAtual() u: UsuarioJwt) {
    const data = { ...dto, enderecoJson: { ...dto.enderecoJson }, alteradoPor: u.sub };
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.empresaConfig.findUnique({ where: { id: 1 } });
      const depois = await tx.empresaConfig.upsert({
        where: { id: 1 },
        create: { id: 1, ...data, criadoPor: u.sub },
        update: data,
      });
      await this.audit.log({ entidade: 'empresa_config', entidadeId: '1', acao: 'alterado', dadosAntes: antes, dadosDepois: depois }, tx);
      return depois;
    });
  }
}

@Module({ controllers: [EmpresaConfigController] })
export class EmpresaConfigModule {}
