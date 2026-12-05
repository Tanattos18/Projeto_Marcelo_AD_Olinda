import { Body, Controller, Get, Module, Put } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, Min, ValidateNested } from 'class-validator';
import { EnderecoDto, SoDigitos } from '../common/dtos';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';

/** Horas de SLA por prioridade (RN-REF-005). */
class SlaDto {
  @IsInt() @Min(1) @Max(720) baixa: number;
  @IsInt() @Min(1) @Max(720) media: number;
  @IsInt() @Min(1) @Max(720) alta: number;
  @IsInt() @Min(1) @Max(720) urgente: number;
}

/** RN-REF-006: base da comissão. */
class RegraComissaoDto {
  @IsIn(['servicos_e_pecas', 'servicos']) base: 'servicos_e_pecas' | 'servicos';
}

/** Fiscal da NFS-e (Goiânia). */
class NfseConfigDto {
  @IsBoolean() optanteSimples: boolean;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(5) aliquotaIss: number;
  @IsOptional() @IsString() codigoTributarioMunicipio?: string;
  @IsBoolean() incluirPecas: boolean;
}

class EmpresaConfigDto {
  @IsString() razaoSocial: string;
  @IsString() nomeFantasia: string;
  @SoDigitos() @Matches(/^\d{14}$/, { message: 'cnpj deve ter 14 dígitos' }) cnpj: string;
  @IsOptional() @IsString() inscricaoMunicipal?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() telefone?: string;
  @ValidateNested() @Type(() => EnderecoDto) enderecoJson: EnderecoDto;
  @IsOptional() @ValidateNested() @Type(() => SlaDto) slaJson?: SlaDto;
  @IsOptional() @ValidateNested() @Type(() => RegraComissaoDto) regraComissaoJson?: RegraComissaoDto;
  @IsOptional() @ValidateNested() @Type(() => NfseConfigDto) nfseJson?: NfseConfigDto;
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
    const { slaJson, regraComissaoJson, nfseJson, ...resto } = dto;
    const data = {
      ...resto,
      enderecoJson: { ...dto.enderecoJson },
      ...(slaJson && { slaJson: { ...slaJson } }),
      ...(regraComissaoJson && { regraComissaoJson: { ...regraComissaoJson } }),
      ...(nfseJson && { nfseJson: { ...nfseJson } }),
      alteradoPor: u.sub,
    };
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
