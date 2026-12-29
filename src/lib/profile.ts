export const genderOptions = [
  { value: 'male', label: 'Masculino' }, { value: 'female', label: 'Feminino' },
  { value: 'other', label: 'Outro' }, { value: 'undisclosed', label: 'Prefiro não informar' },
]

export function greeting(name?: string, gender?: string | null) {
  const first = name?.trim().split(/\s+/)[0]
  if (!first) return 'Boas-vindas à nossa igreja!'
  if (gender === 'male') return 'Seja bem-vindo, ' + first + '!'
  if (gender === 'female') return 'Seja bem-vinda, ' + first + '!'
  return 'Boas-vindas, ' + first + '!'
}

export function dayGreeting(now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', hourCycle: 'h23', hour: '2-digit',
  }).format(now))
  return hour >= 18 || hour < 5 ? 'Boa noite' : hour >= 12 ? 'Boa tarde' : 'Bom dia'
}
