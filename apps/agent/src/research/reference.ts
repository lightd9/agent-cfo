import { createArtifact, type ResearchNarrative } from './contract.ts';
import type { EvidencePack } from './evidence.ts';
import { payloadFromNarrative } from './writer.ts';

/** Editorial reference checked against the retained source pack. Never passes the model sale gate. */
export function referenceArtifact(pack:EvidencePack){
  const supplement='S_SUPPLEMENT',cfo='S_CFO',late='S_000104581026000095',governance='S_000104581026000090';
  const narrative:ResearchNarrative={
    executiveSummary:[
      {text:'The latest furnished results show substantial year-over-year revenue growth, high GAAP gross profitability and stronger operating cash generation. These are reported outcomes rather than a forecast of future stock returns. The growth and cash evidence support a constructive operating view, but cannot settle the valuation question.',sourceIds:[supplement],factIds:['F_REVENUE','F_REVENUE_GROWTH','F_GROSS_MARGIN','F_OPERATING_CASH']},
      {text:'The late-filing notice materially qualifies that view: NVIDIA reported internal-control weaknesses and an ongoing independent investigation while its latest quarterly report remained outstanding. The notice distinguishes unreliable controls conclusions from historical financial statements, which it says were not misstated by those weaknesses. Treat the earnings release as unaudited furnished evidence and watch completion of the delayed report.',sourceIds:[late],factIds:[]},
    ],bullCase:[
      {text:'Revenue expansion alongside high gross profitability suggests demand is translating into operating scale rather than only shipment volume. Management attributes growth to new infrastructure products and continued demand for its existing platform; that explanation is management commentary, not independent proof of durable demand.',sourceIds:[supplement,cfo],factIds:['F_REVENUE','F_REVENUE_GROWTH','F_GROSS_MARGIN']},
      {text:'Operating cash flow increased over the comparable prior-year quarter, giving the earnings expansion a cash counterpart. This supports funding capacity, although working-capital and tax-payment timing mean the improvement should not be extrapolated mechanically.',sourceIds:[supplement,cfo],factIds:['F_OPERATING_CASH','F_EPS']},
    ],bearCase:[
      {text:'The delayed quarterly filing and disclosed control weaknesses reduce confidence in timely, complete financial disclosure. Management disclosed no resulting misstatement of previously issued historical statements, so a claim that past earnings are false would go beyond this evidence.',sourceIds:[late],factIds:[]},
      {text:'Management expects lower gross margins in the next quarter while ramping new products. Strong current revenue and gross margin therefore do not by themselves establish stable future unit economics; customer financing, receivables and guarantee commitments also warrant scrutiny.',sourceIds:[cfo,supplement],factIds:['F_GROSS_MARGIN']},
    ],risks:[
      {text:'Disclosure and governance risk: the independent investigation, internal-control weaknesses and review of controlled-product shipments may affect future disclosures or regulatory exposure. A later filing reinstated the chief executive, which does not itself establish that the investigation or control remediation was completed.',sourceIds:[late,governance],factIds:[]},
      {text:'Demand and counterparty risk: revenue is concentrated among a limited customer group, and financing or guarantee commitments can link NVIDIA to the health of infrastructure partners. Contractual maximum exposure is not a current cash payment or a forecast loss.',sourceIds:[supplement,cfo],factIds:[]},
      {text:'Execution and margin risk: a rapid architecture transition, supplier dependence and infrastructure buildout can change product mix, working capital and gross profitability. Management expects some margin compression, so strong current margins should be monitored rather than assumed permanent.',sourceIds:[cfo,'S_EARNINGS'],factIds:['F_GROSS_MARGIN','F_OPERATING_CASH']},
    ],thesisChanges:[
      {direction:'strengthen',observable:'Publication of the delayed quarterly report and specific, verifiable progress on the disclosed internal-control remediation.',text:'A complete quarterly report and credible remediation would strengthen confidence in the disclosure foundation; further delay, new control issues or changed historical statements would weaken it.',sourceIds:[late],factIds:[]},
      {direction:'either',observable:'Next reported comparable-quarter revenue, GAAP gross margin and operating cash conversion relative to this retained baseline.',text:'Sustained growth with cash generation would strengthen the operating thesis. Slower demand, margin deterioration or weaker conversion of earnings to cash would weaken it even if headline revenue remained large.',sourceIds:[supplement,cfo],factIds:['F_REVENUE','F_GROSS_MARGIN','F_OPERATING_CASH']},
      {direction:'either',observable:'New disclosures about customer payment terms, credit guarantees, infrastructure-partner defaults and the controlled-product shipment review.',text:'Stable collections and bounded partner exposure would support the thesis. Calls on guarantees, worsening customer collection or adverse export-compliance findings would weaken it.',sourceIds:[cfo,supplement,late],factIds:[]},
    ],
  };
  return createArtifact(payloadFromNarrative(pack,narrative,{method:'reference-reviewed',model:null,responseId:null,latencyMs:0,inputTokens:null,outputTokens:null,estimatedCostUsd:0,costBasis:'Manually source-checked editorial reference; no model API call and no treasury spend.'},'nvda-reference-2026-12-07'));
}
