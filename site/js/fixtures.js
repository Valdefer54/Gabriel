/*
 * Lab_Fixtures for the Gabriel landing page Simulator.
 *
 * Everything here is fictional: parties, offices, accounts, figures and
 * clauses are invented. Nothing is copied from a real article, post or contract.
 * The `url` values only decide how the Mock_Browser address bar looks; nothing
 * is ever fetched from them. The pages are simulations, not affiliated with
 * The Atlantic, X or Uber.
 *
 * Fixture fields:
 *  - id, kind ('article' | 'thread' | 'document'), renderer ('atlantic' | 'x' |
 *    'uber'), fictional (always true), title, url, lang ('en' | 'es').
 *  - meta: renderer-specific bag.
 *      atlantic: section, byline, listenLabel, dek, dateLine
 *      x:        handle, displayName, timestamp, counts { replies, reposts, likes, views }
 *      uber:     toc [{ page, label }]
 *  - pages [{ page, label, text }] for articles and documents, or
 *    posts [{ index, author, text }] for threads (page = post index).
 *  - findings: [{ id, kind?, category, title, explanation, question, evidence }]
 *  - answers:  [{ question, answer, evidence }]
 *
 * Authoring rules:
 *  - Every evidence `quote` is a verbatim substring of the text of the page or
 *    post named by `page`, in that fixture's language, with numbers, negations
 *    and expressions of doubt unchanged. Quotes are unique on their page unless
 *    tagged `ambiguous: true`.
 *  - `valid` records the author's intent for the test suite only. The Simulator
 *    never reads it; it runs the Quote_Verifier at runtime.
 *  - `valid: false` entries carry a `reason` (altered wording or wrong page).
 *  - `kind` on a Finding is a test tag: 'amount' or 'negation'.
 *  - Categories are the extension's own. title, explanation, question and
 *    answer stay in English even when the evidence is Spanish.
 *
 * Classic script: no import/export, no fetch.
 */
(function () {
  'use strict';

  var root = typeof window !== 'undefined' ? window : globalThis;
  root.Gabriel = root.Gabriel || {};

  root.Gabriel.fixtures = [
    {
      id: 'atlantic',
      kind: 'article',
      renderer: 'atlantic',
      fictional: true,
      title: 'The Coalition That Cannot Agree on Its Own Budget',
      url: 'https://www.theatlantic.com/podcasts/2026/12/israel-government-netanyahu-eisenkot/689636/',
      lang: 'en',
      meta: {
        section: 'Podcasts',
        byline: 'By a staff writer (fictional composite)',
        listenLabel: 'Listen: 38 min',
        dek: 'A fictional government survives one more week, but the quarrel over defense spending is only getting louder.',
        dateLine: 'December 4, 2026'
      },
      pages: [
        {
          page: 1,
          label: 'Page 1',
          text:
            'The coalition that has governed for fourteen months came within one vote of collapse last Thursday, and the argument that nearly broke it is still unresolved.\n\n' +
            'At the center of the dispute is a defense budget that the prime minister\'s office wants raised to 9.4 billion crowns. ' +
            'The junior partner, a party of rural moderates, says the money would be better spent on hospitals and rail lines.\n\n' +
            'A poll published on Sunday found that 61 percent of voters oppose the increase. ' +
            'The opposition leader called the result a verdict on the whole government and demanded fresh elections.\n\n' +
            'The prime minister\'s office did not confirm that a confidence vote had been requested, and a spokesperson said the government has not changed its position on the budget.'
        },
        {
          page: 2,
          label: 'Page 2',
          text:
            'Insiders describe a coalition held together by habit. One senior aide, speaking anonymously, said the partners have never trusted each other and never will.\n\n' +
            'Critics of the budget say that anyone who supports it wants endless war. Supporters reply that the critics are naive about the region.\n\n' +
            'The outcome may decide more than one budget. If the junior partner walks away, the government would need to call an election within sixty days, and nobody in the chamber expects that to end well.\n\n' +
            'The coalition agreement, signed in the first week of government, says that disputes over spending are to be settled by a joint committee. The committee has met twice.'
        }
      ],
      findings: [
        {
          id: 'atlantic-amount-budget',
          kind: 'amount',
          category: 'News',
          title: 'The disputed budget figure',
          explanation: 'The article reports the size of the defense budget increase at the center of the dispute.',
          question: 'How large is the proposed defense budget?',
          evidence: [{ quote: 'raised to 9.4 billion crowns', page: 1, valid: true }]
        },
        {
          id: 'atlantic-amount-poll',
          kind: 'amount',
          category: 'Insufficient evidence',
          title: 'A single poll carries the argument',
          explanation: 'The 61 percent figure comes from one poll with no stated sample, method or earlier reading to compare against.',
          question: 'What does the poll say?',
          evidence: [{ quote: '61 percent of voters oppose the increase', page: 1, valid: true }]
        },
        {
          id: 'atlantic-fallacy-verdict',
          category: 'Possible fallacy',
          title: 'One poll treated as a verdict on everything',
          explanation: 'Opposition to one budget line is stretched into a judgment on the whole government, which the poll does not measure.',
          question: 'How does the opposition leader read the poll?',
          evidence: [{ quote: 'called the result a verdict on the whole government', page: 1, valid: true }]
        },
        {
          id: 'atlantic-negation-denial',
          kind: 'negation',
          category: 'News',
          title: 'An official denial, narrowly worded',
          explanation: 'The office does not confirm a confidence vote was requested. That is not the same as saying none was requested.',
          question: 'What did the prime minister\'s office deny?',
          evidence: [
            { quote: 'did not confirm that a confidence vote had been requested', page: 1, valid: true },
            { quote: 'has not changed its position on the budget', page: 1, valid: true }
          ]
        },
        {
          id: 'atlantic-opinion-trust',
          category: 'Opinion',
          title: 'An anonymous aide\'s sweeping judgment',
          explanation: 'A claim about permanent distrust is attributed to one unnamed source and offered as fact about the whole coalition.',
          question: 'What does the anonymous aide say about the partners?',
          evidence: [{ quote: 'have never trusted each other and never will', page: 2, valid: true }]
        },
        {
          id: 'atlantic-fallacy-war',
          category: 'Possible fallacy',
          title: 'Supporters are cast as wanting endless war',
          explanation: 'The criticism attacks supporters\' motives instead of the budget itself.',
          question: 'What do critics say about supporters of the budget?',
          evidence: [{ quote: 'anyone who supports it wants endless war', page: 2, valid: true }]
        },
        {
          id: 'atlantic-bias-naive',
          category: 'Possible bias',
          title: 'Critics are dismissed as naive',
          explanation: 'The reply labels the other side as naive rather than answering its argument.',
          question: 'How do supporters describe the critics?',
          evidence: [{ quote: 'the critics are naive about the region', page: 2, valid: true }]
        },
        {
          id: 'atlantic-insufficient-expectation',
          category: 'Insufficient evidence',
          title: 'A shared expectation with no source',
          explanation: 'The claim that nobody in the chamber expects a good outcome is not tied to any named member or survey.',
          question: 'What happens if the junior partner leaves?',
          evidence: [
            { quote: 'would need to call an election within sixty days', page: 2, valid: true },
            { quote: 'nobody in the chamber expects that to end well', page: 2, valid: true }
          ]
        }
      ],
      answers: [
        {
          question: 'How large is the proposed defense budget?',
          answer: 'The article says the prime minister\'s office wants it raised to 9.4 billion crowns.',
          evidence: [{ quote: 'raised to 9.4 billion crowns', page: 1 }]
        },
        {
          question: 'How does the opposition leader read the poll?',
          answer: 'As a verdict on the whole government, which the poll does not measure.',
          evidence: [{ quote: 'called the result a verdict on the whole government', page: 1 }]
        },
        {
          question: 'What does the anonymous aide say about the partners?',
          answer: 'That they have never trusted each other and never will.',
          evidence: [{ quote: 'have never trusted each other and never will', page: 2 }]
        },
        {
          question: 'What do critics say about supporters of the budget?',
          answer: 'That anyone who supports it wants endless war.',
          evidence: [{ quote: 'anyone who supports it wants endless war', page: 2 }]
        },
        {
          question: 'How do supporters describe the critics?',
          answer: 'As naive about the region.',
          evidence: [{ quote: 'the critics are naive about the region', page: 2 }]
        },
        {
          question: 'What does the poll say?',
          answer: 'It found that 61 percent of voters oppose the increase.',
          evidence: [{ quote: '61 percent of voters oppose the increase', page: 1 }]
        },
        {
          question: 'What did the prime minister\'s office deny?',
          answer: 'It did not confirm that a confidence vote had been requested. That is a non-confirmation, not a statement that no vote was requested.',
          evidence: [{ quote: 'did not confirm that a confidence vote had been requested', page: 1 }]
        },
        {
          question: 'What happens if the junior partner leaves?',
          answer: 'The government would need to call an election within sixty days.',
          evidence: [{ quote: 'would need to call an election within sixty days', page: 2 }]
        }
      ]
    },

    {
      id: 'x-post',
      kind: 'thread',
      renderer: 'x',
      fictional: true,
      title: 'A fictional X post and replies',
      url: 'https://x.com/scthchen/status/2127738591954567500',
      lang: 'en',
      meta: {
        handle: '@fictional_observer',
        displayName: 'Fictional Observer',
        timestamp: '9:41 AM · Dec 4, 2026',
        counts: { replies: 5, reposts: 212, likes: 1840, views: '48.2K' }
      },
      posts: [
        {
          index: 1,
          author: 'Fictional Observer (@fictional_observer)',
          text: 'Hot take: the new transit app is slower than the old paper map, and the city paid 2.3 million for it. Nobody asked for this.'
        },
        {
          index: 2,
          author: 'Reply One (@reply_one_example)',
          text: 'Oh sure, because spending 2.3 million on an app nobody asked for is exactly what fiscal genius looks like. Bravo.'
        },
        {
          index: 3,
          author: 'Reply Two (@reply_two_example)',
          text: 'Everyone who works at city hall is useless. If you disagree you are part of the problem.'
        },
        {
          index: 4,
          author: 'Reply Three (@reply_three_example)',
          text: 'Wake up, sheeple. They are laughing at us while we pay for it. Share before they delete this!'
        },
        {
          index: 5,
          author: 'Reply Four (@reply_four_example)',
          text: 'The city did not pay 2.3 million. The contract lists 1.8 million, and the rest has not been spent yet.'
        },
        {
          index: 6,
          author: 'Reply Five (@reply_five_example)',
          text: 'me opening the app to find my bus: 404 bus not found'
        }
      ],
      findings: [
        {
          id: 'x-opinion-slower',
          category: 'Opinion',
          title: 'A comparison offered as a hot take',
          explanation: 'The claim that the app is slower than a paper map is a personal judgment with no timing or test behind it.',
          question: 'What does the original post claim about the app?',
          evidence: [{ quote: 'the new transit app is slower than the old paper map', page: 1, valid: true }]
        },
        {
          id: 'x-amount-cost',
          kind: 'amount',
          category: 'Insufficient evidence',
          title: 'A cost figure with no source',
          explanation: 'The post states what the city paid but links to no contract, budget line or report.',
          question: 'How much does the original post say the city paid?',
          evidence: [{ quote: 'the city paid 2.3 million for it', page: 1, valid: true }]
        },
        {
          id: 'x-sarcasm-genius',
          category: 'Possible sarcasm',
          title: 'Praise that reads as an insult',
          explanation: 'The reply calls the spending fiscal genius and ends with "Bravo", which suggests the opposite of approval.',
          question: 'Is the first reply sincere?',
          evidence: [{ quote: 'exactly what fiscal genius looks like', page: 2, valid: true }]
        },
        {
          id: 'x-fallacy-useless',
          category: 'Possible fallacy',
          title: 'Disagreement is turned into guilt',
          explanation: 'The reply condemns every city hall worker, then frames anyone who objects as part of the problem.',
          question: 'What does the second reply say about people who disagree?',
          evidence: [
            { quote: 'Everyone who works at city hall is useless', page: 3, valid: true },
            { quote: 'If you disagree you are part of the problem', page: 3, valid: true }
          ]
        },
        {
          id: 'x-ragebait-delete',
          category: 'Possible ragebait',
          title: 'Urgency and a hidden-truth claim',
          explanation: 'The reply stirs anger with a us-versus-them framing and pressures readers to share before a supposed deletion.',
          question: 'What does the third reply ask readers to do?',
          evidence: [{ quote: 'Share before they delete this!', page: 4, valid: true }]
        },
        {
          id: 'x-negation-correction',
          kind: 'negation',
          category: 'News',
          title: 'A correction with a different figure',
          explanation: 'The reply denies the 2.3 million figure and gives 1.8 million from a contract, but links no document.',
          question: 'What does the fourth reply say the city paid?',
          evidence: [
            { quote: 'The city did not pay 2.3 million', page: 5, valid: true },
            { quote: 'the rest has not been spent yet', page: 5, valid: true }
          ]
        },
        {
          id: 'x-meme-404',
          category: 'Meme or humor',
          title: 'A joke about the app failing',
          explanation: 'The reply is a lighthearted meme-style line and makes no factual claim.',
          question: 'Is the last reply a factual claim?',
          evidence: [{ quote: '404 bus not found', page: 6, valid: true }]
        }
      ],
      answers: [
        {
          question: 'Is the first reply sincere?',
          answer: 'Probably not. It calls the spending fiscal genius in a way that reads as sarcasm.',
          evidence: [{ quote: 'exactly what fiscal genius looks like', page: 2 }]
        },
        {
          question: 'What does the second reply say about people who disagree?',
          answer: 'That anyone who disagrees is part of the problem.',
          evidence: [{ quote: 'If you disagree you are part of the problem', page: 3 }]
        },
        {
          question: 'Is the last reply a factual claim?',
          answer: 'No. It is a joke about the app failing.',
          evidence: [{ quote: '404 bus not found', page: 6 }]
        },
        {
          question: 'What does the original post claim about the app?',
          answer: 'That it is slower than the old paper map.',
          evidence: [{ quote: 'the new transit app is slower than the old paper map', page: 1 }]
        },
        {
          question: 'How much does the original post say the city paid?',
          answer: '2.3 million, with no source given.',
          evidence: [{ quote: 'the city paid 2.3 million for it', page: 1 }]
        },
        {
          question: 'What does the fourth reply say the city paid?',
          answer: 'It says the city did not pay 2.3 million and that the contract lists 1.8 million.',
          evidence: [
            { quote: 'The city did not pay 2.3 million', page: 5 },
            { quote: 'The contract lists 1.8 million', page: 5 }
          ]
        },
        {
          question: 'What does the third reply ask readers to do?',
          answer: 'It asks them to share the post before it is deleted.',
          evidence: [{ quote: 'Share before they delete this!', page: 4 }]
        }
      ]
    },

    {
      id: 'uber-terms',
      kind: 'document',
      renderer: 'uber',
      fictional: true,
      title: 'Condiciones de uso de la plataforma (extracto ficticio)',
      url: 'https://www.uber.com/co/es/legal/general-terms-of-use/',
      lang: 'es',
      meta: {
        toc: [
          { page: 1, label: '1. Objeto' },
          { page: 2, label: '2. Uso de la plataforma' },
          { page: 3, label: '3. Pagos y tarifas' },
          { page: 4, label: '4. Responsabilidad' }
        ]
      },
      pages: [
        {
          page: 1,
          label: 'Sección 1: Objeto',
          text:
            'Estas condiciones regulan el acceso y el uso de la plataforma por parte de las personas usuarias en el territorio de Colombia. ' +
            'Al crear una cuenta, usted acepta estas condiciones.\n\n' +
            'La plataforma conecta a las personas usuarias con conductores independientes. El servicio de transporte lo presta el conductor, y la empresa solo ofrece la herramienta tecnológica.'
        },
        {
          page: 2,
          label: 'Sección 2: Uso de la plataforma',
          text:
            'Usted debe tener al menos 18 años para usar la plataforma. Usted es responsable de mantener la confidencialidad de su cuenta.\n\n' +
            'La empresa podrá suspender una cuenta sin previo aviso cuando detecte actividad sospechosa. ' +
            'La empresa podrá modificar estas condiciones en cualquier momento y el uso continuado implica su aceptación.'
        },
        {
          page: 3,
          label: 'Sección 3: Pagos y tarifas',
          text:
            'La cancelación de un viaje después de cinco minutos de aceptado generará un cargo de COP 6.500.\n\n' +
            'Las tarifas pueden variar según la demanda, y la empresa no garantiza el precio estimado antes del viaje. ' +
            'El cobro se realizará con el medio de pago registrado en la cuenta.'
        },
        {
          page: 4,
          label: 'Sección 4: Responsabilidad',
          text:
            'La empresa no será responsable por daños indirectos derivados del uso de la plataforma.\n\n' +
            'En cualquier caso, la responsabilidad total de la empresa no excederá el valor pagado por el viaje en cuestión. ' +
            'Usted acepta resolver cualquier disputa mediante arbitraje individual.'
        }
      ],
      findings: [
        {
          id: 'uber-amount-cancel',
          kind: 'amount',
          category: 'News',
          title: 'A cancellation fee applies after five minutes',
          explanation: 'The document sets a fixed cancellation charge that applies once a trip has been accepted for more than five minutes.',
          question: 'How much is the cancellation fee?',
          evidence: [{ quote: 'un cargo de COP 6.500', page: 3, valid: true }]
        },
        {
          id: 'uber-negation-price',
          kind: 'negation',
          category: 'Possible bias',
          title: 'The estimated price is not guaranteed',
          explanation: 'Fares may vary with demand and the company does not guarantee the estimate shown before the trip, so the clause favors the company.',
          question: 'Is the estimated price guaranteed?',
          evidence: [{ quote: 'no garantiza el precio estimado antes del viaje', page: 3, valid: true }]
        },
        {
          id: 'uber-negation-liability',
          kind: 'negation',
          category: 'Insufficient evidence',
          title: 'Liability is excluded without defining "indirect"',
          explanation: 'The company excludes responsibility for indirect damages but the text does not say which damages count as indirect.',
          question: 'Is the company responsible for indirect damages?',
          evidence: [{ quote: 'no será responsable por daños indirectos', page: 4, valid: true }]
        },
        {
          id: 'uber-ambiguous-podra',
          category: 'Possible bias',
          title: 'The company keeps wide unilateral powers',
          explanation: 'The same opening phrase introduces two separate powers: suspending accounts without notice and changing the terms at any time. The short phrase alone matches both places.',
          question: 'What may the company do without notice?',
          evidence: [
            { quote: 'La empresa podrá', page: 2, valid: true, ambiguous: true },
            { quote: 'suspender una cuenta sin previo aviso', page: 2, valid: true }
          ]
        },
        {
          id: 'uber-bad-fee',
          category: 'Possible bias',
          title: 'Cancellation fee with an altered amount (verification demo)',
          explanation: 'This prepared finding quotes the fee with a different amount, so the Quote_Verifier rejects it and the finding is withheld.',
          question: null,
          evidence: [{ quote: 'un cargo de COP 8.500', page: 3, valid: false, reason: 'altered amount' }]
        }
      ],
      answers: [
        {
          question: 'How much is the cancellation fee?',
          answer: 'COP 6.500, after a trip has been accepted for more than five minutes.',
          evidence: [{ quote: 'un cargo de COP 6.500', page: 3 }]
        },
        {
          question: 'Is the estimated price guaranteed?',
          answer: 'No. The document says the company does not guarantee the estimated price before the trip.',
          evidence: [{ quote: 'no garantiza el precio estimado antes del viaje', page: 3 }]
        },
        {
          question: 'Is the company responsible for indirect damages?',
          answer: 'The document says it will not be responsible for indirect damages arising from use of the platform.',
          evidence: [{ quote: 'no será responsable por daños indirectos', page: 4 }]
        },
        {
          question: 'What may the company do without notice?',
          answer: 'It may suspend an account without notice when it detects suspicious activity.',
          evidence: [{ quote: 'suspender una cuenta sin previo aviso', page: 2 }]
        }
      ]
    }
  ];
})();
