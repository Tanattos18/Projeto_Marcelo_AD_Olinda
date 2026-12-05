import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Image, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import SignatureScreen from 'react-native-signature-canvas';
import { db, listarOs, obterOs, OsLocal, Resposta } from './db';
import { adicionarFoto, registrar, salvarAssinatura, sincronizar } from './sync';
import { entrar, Sessao } from './sessao';
import { Botao, Campo, Cartao, cores, s, Titulo } from './ui';

const hora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : 'sem horário';
const STATUS: Record<string, string> = { agendada: 'Agendada', em_execucao: 'Em execução', finalizada: 'Finalizada', cancelada: 'Cancelada', aberta: 'Aberta' };

export function Login({ aoEntrar }: { aoEntrar: (s: Sessao) => void }) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [carregando, setCarregando] = useState(false);
  return (
    <ScrollView contentContainerStyle={{ padding: 24, gap: 16, flexGrow: 1, justifyContent: 'center' }}>
      <Text style={[s.titulo, { fontSize: 24, textAlign: 'center' }]}>App do Técnico</Text>
      <Campo rotulo="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Campo rotulo="Senha" value={senha} onChangeText={setSenha} secureTextEntry autoComplete="password" />
      <Botao
        titulo="Entrar"
        carregando={carregando}
        onPress={async () => {
          setCarregando(true);
          try {
            aoEntrar(await entrar(email.trim(), senha));
          } catch (e) {
            Alert.alert('Não foi possível entrar', e instanceof Error ? e.message : String(e));
          } finally {
            setCarregando(false);
          }
        }}
      />
      <Text style={[s.suave, { textAlign: 'center' }]}>Sem internet? Funciona se você entrou online nos últimos 7 dias.</Text>
    </ScrollView>
  );
}

/** RF-REF-033: OS do técnico, hoje ou semana. */
export function Lista({ abrir, versao }: { abrir: (id: string) => void; versao: number }) {
  const [ordens, setOrdens] = useState<OsLocal[]>([]);
  const [filtro, setFiltro] = useState<'hoje' | 'semana'>('hoje');
  useEffect(() => {
    listarOs().then(setOrdens);
  }, [versao]);
  const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const visiveis = ordens.filter(
    (o) => filtro === 'semana' || o.status === 'em_execucao' || (o.agendadoPara && new Date(o.agendadoPara).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) === hoje),
  );
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', gap: 8, padding: 16, paddingBottom: 8 }}>
        {(['hoje', 'semana'] as const).map((f) => (
          <View key={f} style={{ flex: 1 }}>
            <Botao titulo={f === 'hoje' ? 'Hoje' : 'Semana'} variante={filtro === f ? 'primario' : 'contorno'} onPress={() => setFiltro(f)} />
          </View>
        ))}
      </View>
      <FlatList
        data={visiveis}
        keyExtractor={(o) => o.id}
        contentContainerStyle={{ padding: 16, gap: 12 }}
        ListEmptyComponent={<Text style={s.suave}>Nenhuma OS {filtro === 'hoje' ? 'para hoje' : 'na semana'}. Puxe para sincronizar.</Text>}
        renderItem={({ item: o }) => (
          <Pressable onPress={() => abrir(o.id)} accessibilityRole="button">
            <Cartao>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[s.texto, { fontWeight: '700' }]}>{hora(o.agendadoPara)}</Text>
                <Text style={{ color: o.status === 'em_execucao' ? cores.alerta : cores.suave, fontWeight: '600' }}>{STATUS[o.status]}</Text>
              </View>
              <Text style={s.texto}>{o.chamado.cliente.nome}</Text>
              {o.chamado.local && (
                <Text style={s.suave}>
                  {o.chamado.local.apelido} · {o.chamado.local.enderecoJson.logradouro}, {o.chamado.local.enderecoJson.numero} · {o.chamado.local.enderecoJson.bairro}
                </Text>
              )}
              <Text style={s.suave}>{o.numero}</Text>
            </Cartao>
          </Pressable>
        )}
      />
    </View>
  );
}

/** Execução em campo — tudo funciona offline (RF-REF-034/035/036). */
export function DetalheOs({ id, voltar, mudou }: { id: string; voltar: () => void; mudou: () => void }) {
  const [os, setOs] = useState<OsLocal | null>(null);
  const [fotos, setFotos] = useState<{ id: string; uri: string; tipo: string; enviada: number }[]>([]);
  const [assinando, setAssinando] = useState(false);
  const [nomeAssinante, setNomeAssinante] = useState('');
  const [assinatura, setAssinatura] = useState<{ uri: string; enviada: number } | null>(null);
  const [diagnostico, setDiagnostico] = useState('');
  const [solucao, setSolucao] = useState('');

  const recarregar = useCallback(async () => {
    const o = await obterOs(id);
    setOs(o);
    setDiagnostico(o?.diagnostico ?? '');
    setSolucao(o?.solucao ?? '');
    setNomeAssinante(o?.assinaturaNome ?? '');
    const d = await db();
    setFotos(await d.getAllAsync('SELECT id, uri, tipo, enviada FROM fotos WHERE osId = ?', id));
    setAssinatura(await d.getFirstAsync('SELECT uri, enviada FROM assinaturas WHERE osId = ?', id));
  }, [id]);
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  if (!os) return null;
  const emCampo = os.status === 'em_execucao';
  const feito = async (fn: () => Promise<void>) => {
    await fn();
    await recarregar();
    mudou();
    sincronizar().then(mudou); // tenta já; offline fica na fila
  };

  const tirarFoto = async (tipo: 'antes' | 'depois' | 'laudo' | 'assinatura') => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return Alert.alert('Câmera', 'Permita o uso da câmera nas configurações.');
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!r.canceled) await feito(() => adicionarFoto(id, tipo, r.assets[0].uri));
  };

  const responder = (i: number, resposta: Resposta['resposta']) =>
    feito(() => registrar(id, 'checklist', { respostas: os.checklist.map((c, j) => (j === i ? { ...c, resposta } : c)) }));

  const finalizar = () => {
    const falta = [!diagnostico.trim() && 'diagnóstico', !solucao.trim() && 'solução', !assinatura && !fotos.some((f) => f.tipo === 'assinatura') && 'assinatura'].filter(Boolean);
    if (falta.length) return Alert.alert('Falta para finalizar', falta.join(', '));
    Alert.alert('Finalizar OS', 'Confirma a finalização?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Finalizar', onPress: () => feito(() => registrar(id, 'finalizar')) },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 48 }}>
      <Pressable onPress={voltar} accessibilityRole="button"><Text style={{ color: cores.primaria, fontSize: 16 }}>‹ Voltar</Text></Pressable>
      <Cartao>
        <Titulo>{os.numero} · {STATUS[os.status]}</Titulo>
        <Text style={s.texto}>{os.chamado.cliente.nome}{os.chamado.cliente.telefone ? ` · ${os.chamado.cliente.telefone}` : ''}</Text>
        {os.chamado.local && (
          <Text style={s.suave}>
            {os.chamado.local.apelido}: {os.chamado.local.enderecoJson.logradouro}, {os.chamado.local.enderecoJson.numero} – {os.chamado.local.enderecoJson.bairro}, {os.chamado.local.enderecoJson.cidade}
            {os.chamado.local.acesso ? `\nAcesso: ${os.chamado.local.acesso}` : ''}
          </Text>
        )}
        {os.chamado.equipamento && <Text style={s.suave}>{[os.chamado.equipamento.tipo, os.chamado.equipamento.marca, os.chamado.equipamento.modelo, os.chamado.equipamento.capacidade].filter(Boolean).join(' · ')}</Text>}
        <Text style={s.texto}>{os.chamado.descricao}</Text>
        {[...os.itensServico, ...os.itensPeca].map((i, k) => <Text key={k} style={s.suave}>• {i.descricao} × {Number(i.qtd)}</Text>)}
      </Cartao>

      {os.status === 'agendada' && <Botao titulo="Iniciar atendimento" onPress={() => feito(() => registrar(id, 'iniciar'))} />}
      {os.status === 'cancelada' && <Text style={{ color: cores.perigo }}>OS cancelada pelo escritório.</Text>}

      {(emCampo || os.status === 'finalizada') && (
        <>
          {os.checklist.length > 0 && (
            <Cartao>
              <Titulo>Checklist</Titulo>
              {os.checklist.map((c, i) => (
                <View key={c.pergunta} style={{ gap: 6, paddingVertical: 6 }}>
                  <Text style={s.texto}>{c.pergunta}</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {(['ok', 'nao_ok', 'na'] as const).map((v) => (
                      <View key={v} style={{ flex: 1 }}>
                        <Botao
                          titulo={v === 'ok' ? 'OK' : v === 'nao_ok' ? 'Não OK' : 'N/A'}
                          variante={c.resposta === v ? (v === 'nao_ok' ? 'perigo' : 'primario') : 'contorno'}
                          desabilitado={!emCampo}
                          onPress={() => responder(i, v)}
                        />
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </Cartao>
          )}

          <Cartao>
            <Titulo>Laudo</Titulo>
            <Campo rotulo="Diagnóstico" value={diagnostico} onChangeText={setDiagnostico} multiline editable={emCampo} />
            <Campo rotulo="Solução aplicada" value={solucao} onChangeText={setSolucao} multiline editable={emCampo} />
            {emCampo && <Botao titulo="Salvar laudo" variante="contorno" onPress={() => feito(() => registrar(id, 'laudo', { diagnostico, solucao }))} />}
          </Cartao>

          <Cartao>
            <Titulo>Fotos</Titulo>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {fotos.map((f) => (
                <View key={f.id}>
                  <Image source={{ uri: f.uri }} style={{ width: 96, height: 96, borderRadius: 8 }} accessibilityLabel={`Foto ${f.tipo}`} />
                  <Text style={[s.suave, { fontSize: 12 }]}>{f.tipo}{f.enviada ? '' : ' · pendente'}</Text>
                </View>
              ))}
            </View>
            {emCampo && (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['antes', 'depois', 'laudo'] as const).map((t) => (
                  <View key={t} style={{ flex: 1 }}><Botao titulo={t[0].toUpperCase() + t.slice(1)} variante="contorno" onPress={() => tirarFoto(t)} /></View>
                ))}
              </View>
            )}
          </Cartao>

          <Cartao>
            <Titulo>Assinatura do cliente</Titulo>
            {assinatura && <Image source={{ uri: assinatura.uri }} style={{ height: 100, resizeMode: 'contain', backgroundColor: '#fff' }} accessibilityLabel="Assinatura" />}
            {assinatura && <Text style={s.suave}>{nomeAssinante}{assinatura.enviada ? '' : ' · pendente de envio'}</Text>}
            {emCampo && (
              <>
                <Campo rotulo="Nome de quem assina" value={nomeAssinante} onChangeText={setNomeAssinante} />
                <Botao
                  titulo={assinatura ? 'Assinar de novo' : 'Coletar assinatura'}
                  variante="contorno"
                  onPress={() => (nomeAssinante.trim().length < 2 ? Alert.alert('Assinatura', 'Informe o nome de quem vai assinar.') : setAssinando(true))}
                />
                <Botao titulo="Foto do documento assinado" variante="contorno" onPress={() => tirarFoto('assinatura')} />
              </>
            )}
          </Cartao>

          {emCampo && <Botao titulo="Finalizar OS" onPress={finalizar} />}
        </>
      )}

      <Modal visible={assinando} animationType="slide" onRequestClose={() => setAssinando(false)}>
        <View style={{ flex: 1, paddingTop: 48 }}>
          <Text style={[s.titulo, { textAlign: 'center' }]}>Assinatura de {nomeAssinante}</Text>
          <SignatureScreen
            descriptionText=""
            clearText="Limpar"
            confirmText="Salvar"
            onEmpty={() => Alert.alert('Assinatura', 'Peça para o cliente assinar no quadro.')}
            onOK={async (dataUrl: string) => {
              // Assinatura fica num arquivo local até sincronizar (RF-REF-036).
              const arquivo = new File(Paths.document, `assinatura-${id}-${Date.now()}.png`);
              await arquivo.write(dataUrl.replace(/^data:image\/png;base64,/, ''), { encoding: 'base64' });
              setAssinando(false);
              await feito(() => salvarAssinatura(id, arquivo.uri, nomeAssinante.trim()));
            }}
          />
          <View style={{ padding: 16 }}><Botao titulo="Cancelar" variante="contorno" onPress={() => setAssinando(false)} /></View>
        </View>
      </Modal>
    </ScrollView>
  );
}
