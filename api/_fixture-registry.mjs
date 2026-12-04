// Fixture_Text_Registry: server-side allow-list for the Demo_Endpoint.
// Holds the exact page/post text of the three Lab_Fixtures in site/js/fixtures.js.
// Do not edit text by hand: api/_fixture-registry.test.mjs fails if it drifts
// from site/js/fixtures.js. Nothing here imports from site/.
export const FIXTURE_IDS = ['atlantic', 'x', 'uber'];

const registry = {
  atlantic: {
    mode: "noticia",
    pages: [
      {
        "page": 1,
        "text": "The coalition that has governed for fourteen months came within one vote of collapse last Thursday, and the argument that nearly broke it is still unresolved.\n\nAt the center of the dispute is a defense budget that the prime minister's office wants raised to 9.4 billion crowns. The junior partner, a party of rural moderates, says the money would be better spent on hospitals and rail lines.\n\nA poll published on Sunday found that 61 percent of voters oppose the increase. The opposition leader called the result a verdict on the whole government and demanded fresh elections.\n\nThe prime minister's office did not confirm that a confidence vote had been requested, and a spokesperson said the government has not changed its position on the budget."
      },
      {
        "page": 2,
        "text": "Insiders describe a coalition held together by habit. One senior aide, speaking anonymously, said the partners have never trusted each other and never will.\n\nCritics of the budget say that anyone who supports it wants endless war. Supporters reply that the critics are naive about the region.\n\nThe outcome may decide more than one budget. If the junior partner walks away, the government would need to call an election within sixty days, and nobody in the chamber expects that to end well.\n\nThe coalition agreement, signed in the first week of government, says that disputes over spending are to be settled by a joint committee. The committee has met twice."
      }
    ],
    text: "The coalition that has governed for fourteen months came within one vote of collapse last Thursday, and the argument that nearly broke it is still unresolved.\n\nAt the center of the dispute is a defense budget that the prime minister's office wants raised to 9.4 billion crowns. The junior partner, a party of rural moderates, says the money would be better spent on hospitals and rail lines.\n\nA poll published on Sunday found that 61 percent of voters oppose the increase. The opposition leader called the result a verdict on the whole government and demanded fresh elections.\n\nThe prime minister's office did not confirm that a confidence vote had been requested, and a spokesperson said the government has not changed its position on the budget.\nInsiders describe a coalition held together by habit. One senior aide, speaking anonymously, said the partners have never trusted each other and never will.\n\nCritics of the budget say that anyone who supports it wants endless war. Supporters reply that the critics are naive about the region.\n\nThe outcome may decide more than one budget. If the junior partner walks away, the government would need to call an election within sixty days, and nobody in the chamber expects that to end well.\n\nThe coalition agreement, signed in the first week of government, says that disputes over spending are to be settled by a joint committee. The committee has met twice."
  },
  x: {
    mode: "tweet",
    pages: [
      {
        "page": 1,
        "text": "Hot take: the new transit app is slower than the old paper map, and the city paid 2.3 million for it. Nobody asked for this."
      },
      {
        "page": 2,
        "text": "Oh sure, because spending 2.3 million on an app nobody asked for is exactly what fiscal genius looks like. Bravo."
      },
      {
        "page": 3,
        "text": "Everyone who works at city hall is useless. If you disagree you are part of the problem."
      },
      {
        "page": 4,
        "text": "Wake up, sheeple. They are laughing at us while we pay for it. Share before they delete this!"
      },
      {
        "page": 5,
        "text": "The city did not pay 2.3 million. The contract lists 1.8 million, and the rest has not been spent yet."
      },
      {
        "page": 6,
        "text": "me opening the app to find my bus: 404 bus not found"
      }
    ],
    text: "Hot take: the new transit app is slower than the old paper map, and the city paid 2.3 million for it. Nobody asked for this.\nOh sure, because spending 2.3 million on an app nobody asked for is exactly what fiscal genius looks like. Bravo.\nEveryone who works at city hall is useless. If you disagree you are part of the problem.\nWake up, sheeple. They are laughing at us while we pay for it. Share before they delete this!\nThe city did not pay 2.3 million. The contract lists 1.8 million, and the rest has not been spent yet.\nme opening the app to find my bus: 404 bus not found"
  },
  uber: {
    mode: "terminos",
    pages: [
      {
        "page": 1,
        "text": "Estas condiciones regulan el acceso y el uso de la plataforma por parte de las personas usuarias en el territorio de Colombia. Al crear una cuenta, usted acepta estas condiciones.\n\nLa plataforma conecta a las personas usuarias con conductores independientes. El servicio de transporte lo presta el conductor, y la empresa solo ofrece la herramienta tecnológica."
      },
      {
        "page": 2,
        "text": "Usted debe tener al menos 18 años para usar la plataforma. Usted es responsable de mantener la confidencialidad de su cuenta.\n\nLa empresa podrá suspender una cuenta sin previo aviso cuando detecte actividad sospechosa. La empresa podrá modificar estas condiciones en cualquier momento y el uso continuado implica su aceptación."
      },
      {
        "page": 3,
        "text": "La cancelación de un viaje después de cinco minutos de aceptado generará un cargo de COP 6.500.\n\nLas tarifas pueden variar según la demanda, y la empresa no garantiza el precio estimado antes del viaje. El cobro se realizará con el medio de pago registrado en la cuenta."
      },
      {
        "page": 4,
        "text": "La empresa no será responsable por daños indirectos derivados del uso de la plataforma.\n\nEn cualquier caso, la responsabilidad total de la empresa no excederá el valor pagado por el viaje en cuestión. Usted acepta resolver cualquier disputa mediante arbitraje individual."
      }
    ],
    text: "Estas condiciones regulan el acceso y el uso de la plataforma por parte de las personas usuarias en el territorio de Colombia. Al crear una cuenta, usted acepta estas condiciones.\n\nLa plataforma conecta a las personas usuarias con conductores independientes. El servicio de transporte lo presta el conductor, y la empresa solo ofrece la herramienta tecnológica.\nUsted debe tener al menos 18 años para usar la plataforma. Usted es responsable de mantener la confidencialidad de su cuenta.\n\nLa empresa podrá suspender una cuenta sin previo aviso cuando detecte actividad sospechosa. La empresa podrá modificar estas condiciones en cualquier momento y el uso continuado implica su aceptación.\nLa cancelación de un viaje después de cinco minutos de aceptado generará un cargo de COP 6.500.\n\nLas tarifas pueden variar según la demanda, y la empresa no garantiza el precio estimado antes del viaje. El cobro se realizará con el medio de pago registrado en la cuenta.\nLa empresa no será responsable por daños indirectos derivados del uso de la plataforma.\n\nEn cualquier caso, la responsabilidad total de la empresa no excederá el valor pagado por el viaje en cuestión. Usted acepta resolver cualquier disputa mediante arbitraje individual."
  },
};

export function registryEntry(fixtureId) {
  return Object.hasOwn(registry, fixtureId) ? registry[fixtureId] : undefined;
}
