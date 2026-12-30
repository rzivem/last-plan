import { Chess } from './vendor/chess.js';

// Machine identifiers, keyed by neutral catalog ID, independent of display text.
export const MOTIFS = Object.freeze({
  '1.1':'n_fork_kq', '1.2':'n_fork_kr', '1.3':'n_fork_heavies',
  '1.4':'n_fork_q_loose', '1.5':'n_fork_k_passer', '1.6':'p_fork_king',
  '1.7':'p_fork', '1.8':'q_fork_king', '1.9':'q_fork_loose',
  '1.10':'r_fork', '1.11':'b_fork', '1.12':'k_fork',
  '1.13':'promotion_fork', '1.14':'multi_fork', '1.15':'intermezzo_fork',
  '1.16':'fork_mate', '1.17':'weak_point_q_double', '1.18':'double_mate_material',
  '1.19':'double_passer', '1.20':'double_entry', '1.21':'double_weak_pawns',
  '1.22':'q_double_king_zone', '1.23':'absolute_pin', '1.24':'queen_pin',
  '1.25':'entry_pin', '1.26':'pin_tempo', '1.27':'pawn_pin',
  '1.28':'knight_pin', '1.29':'bishop_pin', '1.30':'rook_pin',
  '1.31':'pin_pressure', '1.32':'exploit_pin', '1.33':'pin_skewer',
  '1.34':'k_skewer', '1.35':'q_r_skewer', '1.36':'r_skewer',
  '1.37':'q_p_skewer', '1.38':'xray', '1.39':'k_file_xray',
  '1.40':'discovered_check', '1.41':'discovered_q', '1.42':'discovered_r',
  '1.43':'discovery_sac', '1.44':'double_check', '1.45':'double_check_capture',
  '1.46':'double_check_sac', '1.47':'discovery_attack', '1.48':'discovery_setup',
  '2.1':'decoy_king_mate', '2.2':'decoy_queen', '2.3':'decoy_rook',
  '2.4':'decoy_knight', '2.5':'decoy_pawn', '2.6':'deflection',
  '2.7':'deflect_q_r', '2.8':'deflect_back_rank', '2.9':'deflect_n',
  '2.10':'deflect_b_mate', '2.11':'deflect_p_passer', '2.12':'deflection_sac',
  '2.13':'overload', '2.14':'overload_gain', '2.15':'defender_removal',
  '2.16':'defender_trade', '2.17':'blocker_removal',
  '3.1':'interference', '3.2':'qr_interference', '3.3':'novotny',
  '3.4':'interference_sac', '3.5':'flight_block', '3.6':'promotion_block',
  '3.7':'promotion_block_sac',
  '4.1':'inter_check_capture', '4.2':'inter_check_retreat', '4.3':'inter_trade',
  '4.4':'inter_fork', '4.5':'inter_attack', '4.6':'inter_escape',
  '4.7':'quiet_inter', '4.8':'counter_inter',
  '5.1':'pawn_break', '5.2':'file_break_sac', '5.3':'shield_sac',
  '5.4':'diagonal_sac', '5.5':'exchange_sac_defender', '5.6':'passer_break',
  '5.7':'pawn_lever', '5.8':'center_break', '5.9':'chain_break',
  '5.10':'defender_sac',
  '6.1':'back_rank_mate', '6.2':'diagonal_mate', '6.3':'smothered_q_mate',
  '6.4':'ladder_mate', '6.5':'arabian_mate', '6.6':'queen_shield_mate',
  '6.7':'qn_mate', '6.8':'qb_mate', '6.9':'qr_mate',
  '6.10':'queen_end_mate', '6.11':'sacrifice_mate', '6.12':'mate_net',
  '6.13':'king_cut', '6.14':'smothered_q_sac', '6.15':'self_block_mate',
  '7.1':'opening_p_sac', '7.2':'p_line_sac', '7.3':'p_deflection_sac',
  '7.4':'exchange_file_sac', '7.5':'exchange_diagonal_sac', '7.6':'exchange_point_sac',
  '7.7':'exchange_passer_sac', '7.8':'bishop_shield_sac', '7.9':'knight_f7_sac',
  '7.10':'queen_mate_sac', '7.11':'queen_fork_sac', '7.12':'rook_back_rank_sac',
  '7.13':'breakthrough_sac', '7.14':'pawn_initiative_sac', '7.15':'development_sac',
  '7.16':'material_for_attack', '7.17':'quiet_sac',
  '8.1':'promo_fork', '8.2':'promo_check', '8.3':'promo_mate',
  '8.4':'promo_n', '8.5':'promo_br', '8.6':'promo_n_mate_escape',
  '8.7':'promo_r_stale', '8.8':'passer_tactic', '8.9':'tactical_passer',
  '8.10':'square_rule',
  '9.1':'capture_trap', '9.2':'mate_trap', '9.3':'stalemate_trap',
  '9.4':'punish_blunder', '9.5':'punish_square', '9.6':'punish_development',
  '9.7':'loose_piece', '9.8':'overload_exploit',
  '10.1':'only_defense', '10.2':'counterstrike', '10.3':'return_material',
  '10.4':'trade_attacker', '10.5':'retreat_threat', '10.6':'blockade',
  '10.7':'pin_escape', '10.8':'fork_escape', '10.9':'mate_defense',
  '10.10':'stalemate_save',
  '11.1':'develop', '11.2':'n_before_b', '11.3':'b_before_q',
  '11.4':'castle_developed', '11.5':'castle_long', '11.6':'connect_rooks',
  '11.7':'last_minor', '11.8':'develop_tempo', '11.9':'active_bishop',
  '11.10':'fianchetto', '11.11':'knight_f3_e5', '11.12':'queen_after_minors',
  '11.13':'defer_queen', '11.14':'develop_rook', '11.15':'develop_threat',
  '11.16':'development_lead', '11.17':'catch_up', '11.18':'regroup',
  '11.19':'knight_to_king', '11.20':'bishop_mate_line', '11.21':'rook_flank',
  '11.22':'queen_to_king', '11.23':'coordination', '11.24':'clear_block',
  '12.1':'pawn_center', '12.2':'piece_center', '12.3':'pawn_support_center',
  '12.4':'center_pressure', '12.5':'center_lever', '12.6':'center_lock',
  '12.7':'center_block', '12.8':'center_conversion', '12.9':'flank_space',
  '12.12':'knight_center', '12.13':'entry_control',
  '13.1':'isolated_created', '13.2':'isolated_fixed', '13.3':'isolated_attack',
  '13.4':'backward_created', '13.5':'backward_fixed', '13.6':'doubled_created',
  '13.7':'doubled_attack', '13.9':'flank_weakness', '13.10':'square_loss',
  '13.11':'hole_created', '13.12':'hole_occupied', '13.13':'second_weakness',
  '13.14':'two_weaknesses', '13.15':'structure_repair', '13.16':'isolated_trade',
  '13.17':'isolated_defense', '13.18':'isolated_push', '13.19':'majority_passer',
  '13.20':'isolated_passer', '13.21':'second_passer', '13.22':'chain_support',
  '13.23':'chain_hold', '13.24':'island_ratio', '13.25':'majority',
  '13.26':'minority_attack', '13.27':'minority_setup', '13.29':'chain_base_attack',
  '13.30':'chain_base_defense', '13.31':'diagonal_pawn_trade', '13.32':'pawn_in_front',
  '13.33':'break_setup', '13.34':'closed_storm', '13.35':'opposite_storm',
  '13.36':'stop_storm', '13.37':'majority_break', '13.38':'square_passer',
  '13.40':'pawn_open_sac',
  '14.2':'knight_route', '14.3':'outpost', '14.4':'knight_sixth',
  '14.5':'long_diagonal', '14.6':'bishop_king_zone', '14.7':'bishop_open',
  '14.8':'knight_closed', '14.9':'bad_bishop_lock', '14.10':'good_bishop',
  '14.11':'rook_open', '14.12':'rook_seventh', '14.13':'rooks_seventh',
  '14.14':'rook_behind', '14.15':'rook_ahead', '14.16':'queen_activity',
  '14.17':'queen_center', '14.18':'king_center', '14.19':'king_weakness',
  '14.20':'king_attack', '14.21':'heavy_coordination', '14.22':'qb_battery',
  '14.23':'qn_battery', '14.24':'rb_seventh', '14.25':'focus',
  '14.26':'knight_restrict', '14.27':'bishop_restrict', '14.28':'rook_trap',
  '14.30':'trade_active', '14.31':'trade_defender', '14.32':'trade_attacker',
  '14.34':'avoid_attack_trade', '14.35':'avoid_bad_bishop_trade', '14.36':'force_bad_bishop_trade',
  '14.37':'piece_trap',
  '15.1':'open_file', '15.2':'half_open_file', '15.3':'doubled_rooks',
  '15.4':'file_open', '15.5':'file_switch', '15.6':'seventh_entry',
  '15.7':'eighth_entry', '15.8':'diagonal_control', '15.9':'diagonal_open',
  '15.10':'diagonal_block', '15.11':'invasion_line', '15.12':'invasion_square',
  '15.13':'invasion_setup', '15.14':'fifth_rank',
  '16.1':'luft', '16.2':'castle_safety', '16.3':'castle_right_lost',
  '16.4':'shield_gain', '16.5':'shield_loss', '16.6':'enemy_shield_loss',
  '16.7':'shield_attack', '16.8':'king_safe', '16.9':'king_active',
  '16.10':'back_rank_defense', '16.11':'back_rank_air', '16.12':'shield_destroy_sac',
  '16.13':'fianchetto_target',
  '17.1':'better_end', '17.2':'draw_end', '17.3':'avoid_simplification',
  '17.4':'force_trade', '17.5':'bad_piece_trade', '17.6':'good_enemy_trade',
  '17.7':'weakness_defender_trade', '17.8':'point_defender_trade', '17.9':'winning_pawn_end',
  '17.10':'keep_bishops', '17.11':'break_bishops', '17.12':'queens_defense',
  '17.13':'keep_queens', '17.14':'heavy_trade', '17.15':'technical_trade',
  '18.1':'initiative', '18.2':'keep_initiative', '18.4':'weakness_pressure',
  '18.7':'threat', '18.8':'convert_pressure', '18.9':'prophylaxis',
  '18.11':'regain_initiative', '18.13':'regroup_attack', '18.14':'flank_attack',
  '18.15':'center_counter', '18.16':'two_flanks',
  '19.1':'active_king', '19.2':'king_vs_passer', '19.3':'passer_created',
  '19.4':'passer_push', '19.5':'passer_block', '19.6':'king_cutoff',
  '19.7':'underpromo_stale', '19.8':'two_weaknesses', '19.9':'deny_king',
  '19.10':'opposition', '19.11':'lose_opposition', '19.12':'tarrasch',
  '19.13':'philidor', '19.14':'bridge', '19.15':'end_storm',
  '19.16':'queen_passer_end', '19.18':'trade_ahead', '19.19':'keep_exchange',
  '19.21':'queen_promotion_square',
  '20.1':'line_trade', '20.2':'retreat_attack', '20.3':'defense_threat',
  '20.4':'improving_prophylaxis', '20.5':'weakness_trade', '20.6':'block_develop',
  '20.7':'deflect_open_sac', '20.8':'defender_trade_develop',
  '21.1':'gambit', '21.2':'accepted_gambit', '21.8':'tension',
  '21.9':'d5_choice', '21.10':'c6_choice', '21.11':'d5_fix',
  '21.12':'opening_tempo', '21.13':'repeated_piece', '21.14':'opening_trap',
  '21.15':'trap_taken', '21.16':'book_exit', '21.17':'early_queen',
  '22.3':'exchange_vs_pawns', '22.4':'mate_under_attack', '22.5':'all_defended',
  '22.6':'tactical', '22.7':'winning', '22.8':'lost',
  '22.9':'closed', '22.10':'open', '22.11':'opposite_bishops',
  '22.12':'isolated', '22.13':'mirror', '22.14':'queen_vs_attack',
  '22.15':'both_loose',
  '23.1':'rook_activity', '23.2':'rook_passer_alignment', '23.3':'flank_center_passers',
  '23.4':'four_rooks', '23.5':'seventh_vs_passer', '23.6':'third_rank',
  '23.7':'lucena', '23.8':'philidor', '23.9':'perpetual_queen',
  '23.10':'seventh_king', '23.11':'pawn_end_queens', '23.12':'same_bishops',
  '23.13':'opposite_bishops', '23.14':'wrong_bishop', '23.15':'knight_passer',
  '23.16':'corner_knight', '23.17':'opposition', '23.18':'distant_passer',
  '23.20':'distracted_break', '23.21':'square_rule', '23.23':'protected_passer',
  '23.24':'doubled_passers', '23.26':'exchange_edge', '23.27':'pawnless',
  '23.28':'minors_2v1', '23.29':'q_vs_r', '23.30':'r_vs_p',
  '23.31':'wrong_corner', '23.32':'insufficient_material', '23.33':'forced_win',
  '23.34':'last_pawn_sac', '23.35':'stalemate',
  '24.1':'castle_race', '24.2':'storm_vs_pieces', '24.3':'same_castle_sac',
  '24.4':'closed_attack', '24.5':'bishop_h7_sac', '24.6':'knight_f7_sac',
  '24.7':'exchange_gh_sac', '24.8':'h_open', '24.9':'g_open',
  '24.10':'rook_h', '24.11':'queen_h5_knight_g4', '24.12':'knight_f5',
  '24.13':'bishop_a2_g8', '24.14':'f7_pressure', '24.15':'drive_defender',
  '24.16':'cutoff', '24.17':'quiet_mate_net', '24.18':'uncastled_attack',
  '24.19':'central_king', '24.20':'open_center', '24.22':'regroup',
  '24.24':'weak_square', '24.25':'queen_knight', '24.26':'queen_bishop',
  '24.27':'rooks_seventh', '24.28':'perpetual_over_mate',
  '25.2':'weakness_defense', '25.3':'attacker_trade', '25.4':'counter_flank',
  '25.5':'material_return', '25.6':'passive_defense', '25.7':'active_defense',
  '25.8':'center_counter', '25.9':'trade_attacker', '25.10':'counter_weakness',
  '25.11':'reinforce', '25.12':'king_center', '25.13':'king_flank',
  '25.14':'decline_material', '25.15':'return_surplus', '25.16':'back_rank',
  '25.18':'passer', '25.19':'pin', '25.20':'fork',
  '25.21':'mate', '25.23':'lost_defense', '25.24':'stalemate',
  '26.1':'trade_ahead', '26.2':'keep_pawns', '26.3':'second_weakness',
  '26.4':'end_transition', '26.7':'pawn_lock', '26.8':'majority_passer',
  '26.9':'king_attack', '26.12':'material_position', '26.14':'keep_shield',
  '26.16':'exchange_conversion', '26.17':'two_pawns', '26.18':'queen_end',
  '27.10':'flag',
  '28.1':'piece_blunder', '28.2':'fork_blunder', '28.3':'pin_blunder',
  '28.4':'square_weakness', '28.5':'pawn_weakness', '28.6':'development_lag',
  '28.7':'early_queen', '28.8':'castle_danger', '28.9':'greedy_capture',
  '28.10':'passive', '28.11':'wrong_trade', '28.12':'tactic_missed',
  '28.13':'mate_in_one_missed', '28.14':'end_error',
});

const uci = s => typeof s==='string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(s) ? s : null;
const grades = new Set(['brilliant','great','best','excellent','good','book','forced','inaccuracy','mistake','miss','blunder']);

// evalPos encodes mate as signed (100000 - 100 * moves). Keep terminal
// checkmate separate: signed zero would lose the winning color in JSON.
function score(cp) {
  if(!Number.isFinite(cp)) return null;
  if(Math.abs(cp)<90000) return {cp};
  return {mateWinner:cp>0?'w':'b',mateMoves:(100000-Math.abs(cp))/100};
}

function candidates(lines,color) {
  const values=new Map();
  for(const entry of Array.isArray(lines)?lines:[]){
    if(!Array.isArray(entry)) continue;
    const [move,value]=entry;
    if(!uci(move)||!Number.isFinite(value)) continue;
    const cp=color==='w'?value:-value;
    values.set(move,values.has(move)&&values.get(move)!==cp?null:cp);
  }
  return [...values].filter(([,v])=>v!==null).map(([uci,cp])=>({uci,...score(cp)}));
}

function outcome(g) {
  if(['1-0','0-1','1/2-1/2','*'].includes(g.resultRaw)) return g.resultRaw;
  if(g.result==='d') return '1/2-1/2';
  if(!['w','l'].includes(g.result)||!['white','black'].includes(g.color)) return '*';
  return (g.result==='w')===(g.color==='white')?'1-0':'0-1';
}

function eventData({id,facts},color) {
  if(!Object.hasOwn(MOTIFS,id)) throw Error('Unknown neutral ID '+id);
  // Detector score evidence is originally relative to the mover.
  const sign=color==='w'?1:-1;
  const {rootCp,mateCp,scores,roots,...rest}=facts;
  if(Number.isFinite(rootCp)) rest.root=score(sign*rootCp);
  if(Number.isFinite(mateCp)) rest.mateEval=score(sign*mateCp);
  if(scores) rest.scores=scores.map(v=>score(sign*v));
  if(roots) rest.roots=candidates(Object.entries(roots),color);
  return {id,code:MOTIFS[id],facts:rest};
}

// Only export the selected game. Replay UCI to derive SAN and positions
// rather than trusting free-form notations in a backup.
export async function exportGame(review,active=()=>true) {
  const {g,a,neutralAt}=review, c=new Chess();
  const data={
    schema:'last-plan.game.v1',detector:'neutral.v1',engine:'stockfish',scorePov:'w',
    player:g.color==='white'?'w':g.color==='black'?'b':null,result:outcome(g),
    startFen:c.fen(),moves:[]
  };
  let start=performance.now();
  function positionScore(i) {
    if(c.isCheckmate()) return score(c.turn()==='w'?-100000:100000);
    const cp=a.whiteCp?.[i];
    // On engine timeout the existing analyzer stores zero with no PV or best move.
    if(cp===0 && !a.best?.[i] && a.mpv?.[i]?.length===0 && !c.isDraw()) return null;
    return score(cp);
  }
  let before=positionScore(0);
  for(let i=0;i<g.moves.length;i++){
    if(!active()) return null;
    const move=uci(g.moves[i]);
    if(!move||c.fen()!==a.fens[i]) throw Error('Review position mismatch at '+i);
    const m=c.move({from:move.slice(0,2),to:move.slice(2,4),promotion:move[4]});
    if(m.lan!==move||m.after!==a.fens[i+1]) throw Error('Review move mismatch at '+i);
    const after=positionScore(i+1);
    const multiPV=candidates(a.mpv?.[i],m.color);
    const grade=a.cls?.[i];
    data.moves.push({
      ply:i+1,color:m.color,uci:move,san:m.san,fenAfter:m.after,
      stockfish:{before,after,best:uci(a.best?.[i])||multiPV[0]?.uci||null,multiPV,depth:a.depth?.[i]??null,pv:a.pv?.[i]??null,engineBest:a.engineBest?.[i]??null},
      grade:grades.has(grade)?grade:null,
      ...(neutralAt.openingAt?.(i) ? {opening:neutralAt.openingAt(i)} : {}),
      events:neutralAt(i).map(e=>eventData(e,m.color))
    });
    before=after;
    if(performance.now()-start>16 && i+1<g.moves.length){
      await new Promise(resolve=>setTimeout(resolve,0));
      start=performance.now();
    }
  }
  if(a.audit?.mode==='smart-v8')data.detectorAudit=a.audit;
  return data;
}


// Keep the individual game objects identical to a normal JSON export.
// A batch is prepared sequentially, with cancellation before saving any file.
export async function exportGames(games, makeReview, active=()=>true, progress=()=>{}) {
  const result={schema:'last-plan.games.v1',games:[]};
  for (const [i,g] of games.entries()) {
    if (!active()) return null;
    const review=makeReview(g);
    const data=await exportGame(review,active);
    if (!data || !active()) return null;
    result.games.push(data);
    progress(i+1,games.length);
    // Allow the selection to be cancelled even on runs of short games.
    await new Promise(resolve=>setTimeout(resolve,0));
  }
  return active()?result:null;
}

