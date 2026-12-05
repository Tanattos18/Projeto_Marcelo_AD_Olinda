import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewProps } from 'react-native';

export const cores = {
  primaria: '#0369a1',
  fundo: '#f8fafc',
  borda: '#e2e8f0',
  texto: '#0f172a',
  suave: '#64748b',
  perigo: '#b91c1c',
  alerta: '#b45309',
  ok: '#047857',
};

export function Botao({
  titulo,
  onPress,
  variante = 'primario',
  carregando,
  desabilitado,
}: {
  titulo: string;
  onPress: () => void;
  variante?: 'primario' | 'contorno' | 'perigo';
  carregando?: boolean;
  desabilitado?: boolean;
}) {
  const fundo = variante === 'primario' ? cores.primaria : variante === 'perigo' ? cores.perigo : '#fff';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={desabilitado || carregando}
      style={({ pressed }) => [
        s.botao,
        { backgroundColor: fundo, borderWidth: variante === 'contorno' ? 1 : 0, opacity: pressed || desabilitado ? 0.6 : 1 },
      ]}
    >
      {carregando ? (
        <ActivityIndicator color={variante === 'contorno' ? cores.primaria : '#fff'} />
      ) : (
        <Text style={[s.botaoTexto, { color: variante === 'contorno' ? cores.primaria : '#fff' }]}>{titulo}</Text>
      )}
    </Pressable>
  );
}

export const Campo = (p: TextInputProps & { rotulo: string }) => (
  <View style={{ gap: 4 }}>
    <Text style={s.rotulo}>{p.rotulo}</Text>
    <TextInput placeholderTextColor={cores.suave} {...p} style={[s.input, p.multiline && { minHeight: 80, textAlignVertical: 'top' }, p.style]} />
  </View>
);

export const Cartao = ({ style, ...p }: ViewProps) => <View style={[s.cartao, style]} {...p} />;

export const Titulo = ({ children }: { children: React.ReactNode }) => <Text style={s.titulo}>{children}</Text>;

export const s = StyleSheet.create({
  botao: { minHeight: 48, borderRadius: 8, borderColor: cores.primaria, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  botaoTexto: { fontSize: 16, fontWeight: '600' },
  rotulo: { fontSize: 14, fontWeight: '600', color: cores.texto },
  input: { borderWidth: 1, borderColor: cores.borda, borderRadius: 8, padding: 12, fontSize: 16, backgroundColor: '#fff', color: cores.texto },
  cartao: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: cores.borda, padding: 16, gap: 8 },
  titulo: { fontSize: 18, fontWeight: '700', color: cores.texto },
  suave: { color: cores.suave, fontSize: 14 },
  texto: { color: cores.texto, fontSize: 15 },
});
