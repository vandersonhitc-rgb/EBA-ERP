import Button from '../../components/Button/Button'

function Dashboard() {

  function handleNovaVenda() {
    alert('Nova venda clicada!')
  }

  return (
    <div>
      <h1>Dashboard</h1>

      <p>Bem-vindo ao EBA ERP</p>

      <Button onClick={handleNovaVenda}>
        Nova venda
      </Button>
    </div>
  )
}

export default Dashboard