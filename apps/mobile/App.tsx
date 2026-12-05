import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, SafeAreaView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import NetInfo from '@react-native-community/netinfo';
import { errosFinais, pendencias } from './src/db';
import { Sessao, sair, sessaoAtual } from './src/sessao';
import { sincronizar } from './src/sync';
import { DetalheOs, Lista, Login } from './src/telas';
import { cores } from './src/ui';

const INTERVALO_SYNC = 60_000;

export default function App() {
  const [sessao, setSessao] = useState<Sessao | null | undefined>(undefined);
  const [aberta, setAberta] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const [pendentes, setPendentes] = useState(0);
  const [sincronizando, setSincronizando] = useState(false);
  const [versao, setVersao] = useState(0);

  const atualizar = useCallback(async () => {
    setPendentes(await pendencias());
    setVersao((v) => v + 1);
  }, []);

  const sync = useCallback(async () => {
    setSincronizando(true);
    const r = await sincronizar();
    setSincronizando(false);
    await atualizar();
    return r;
  }, [atualizar]);

  useEffect(() => {
    sessaoAtual().then(setSessao);
  }, []);

  // Ao reconectar e a cada minuto: envia a fila e baixa as OS (RF-REF-037).
  useEffect(() => {
    if (!sessao) return;
    const des = NetInfo.addEventListener((st) => {
      const on = !!st.isConnected && st.isInternetReachable !== false;
      setOnline(on);
      if (on) sync();
    });
    const t = setInterval(() => sync(), INTERVALO_SYNC);
    atualizar();
    return () => {
      des();
      clearInterval(t);
    };
  }, [sessao, sync, atualizar]);

  if (sessao === undefined) return null;
  if (!sessao) return <SafeAreaView style={{ flex: 1, backgroundColor: cores.fundo }}><Login aoEntrar={setSessao} /></SafeAreaView>;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: cores.fundo }}>
      <StatusBar style="dark" />
      <View style={{ paddingTop: 36, paddingHorizontal: 16, paddingBottom: 8, backgroundColor: '#fff', borderBottomWidth: 1, borderColor: cores.borda }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontSize: 18, fontWeight: '700' }}>Olá, {sessao.nome.split(' ')[0]}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              Alert.alert('Sair', pendentes ? `Há ${pendentes} pendência(s) não sincronizada(s). Sair mesmo assim apaga o acesso deste aparelho.` : 'Sair do app?', [
                { text: 'Cancelar', style: 'cancel' },
                { text: 'Sair', style: 'destructive', onPress: async () => { await sair(); setSessao(null); } },
              ])
            }
          >
            <Text style={{ color: cores.suave }}>Sair</Text>
          </Pressable>
        </View>
        {/* Indicador permanente de sincronização (seção 5.9). */}
        <Pressable
          accessibilityRole="button"
          onPress={async () => {
            const r = await sync();
            const erros = await errosFinais();
            if (!r.ok) Alert.alert('Sincronização', r.mensagem ?? 'Sem conexão. Tentaremos de novo.');
            else if (erros.length) Alert.alert('Itens recusados pelo servidor', erros.map((e) => `${e.tipo}: ${e.erro}`).join('\n'));
          }}
          style={{ marginTop: 8, padding: 8, borderRadius: 8, backgroundColor: !online ? '#fee2e2' : pendentes ? '#fef3c7' : '#d1fae5' }}
        >
          <Text style={{ color: !online ? cores.perigo : pendentes ? cores.alerta : cores.ok, fontWeight: '600' }}>
            {!online ? '● Sem internet' : sincronizando ? '↻ Sincronizando…' : '● Online'}
            {pendentes ? ` · ${pendentes} pendente(s) de sincronização` : ' · tudo sincronizado'}
          </Text>
        </Pressable>
      </View>
      {aberta ? (
        <DetalheOs id={aberta} voltar={() => setAberta(null)} mudou={atualizar} />
      ) : (
        <Lista abrir={setAberta} versao={versao} />
      )}
    </SafeAreaView>
  );
}
