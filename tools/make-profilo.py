# Rigenera src/profilo-ks1.js da un progetto .3mf salvato da Anycubic Slicer Next con la Kobra S1 0.4, profilo 0.20mm Standard e PLA nel primo filamento.
# Uso: python3 tools/make-profilo.py progetto.3mf
import json, re, sys, zipfile
c = json.loads(zipfile.ZipFile(sys.argv[1]).read('Metadata/project_settings.config'))
assert c['printer_settings_id'] == 'Anycubic Kobra S1 0.4 nozzle' and c['print_settings_id'].startswith('0.20mm Standard') and c['filament_settings_id'][0].startswith('Anycubic PLA @'), 'profili diversi da quelli attesi'
n = len(c['filament_settings_id']); assert n not in (1, 2, 4), 'servono 3 o 5 filamenti, per riconoscere i valori per filamento'
# modifiche dell'utente rispetto al profilo di sistema: si rimettono i valori di sistema
SISTEMA = {'enable_support': '0', 'sparse_infill_density': '15%'}
mod = {k for s in c['different_settings_to_system'] for k in s.split(';') if k}
assert mod <= set(SISTEMA), 'impostazioni modificate senza valore di sistema: %s' % (mod - set(SISTEMA))
c.update(SISTEMA)
# niente dati di rete, tempi o note; colori, spurghi e modifiche li scrive SP Lab
via = re.compile(r'host|apikey|cafile|timestamp|^notes$|_notes$|flush_volumes|filament_colour|different_settings|filament_is_mixed|filament_mixed|filament_map$')
base, fil = {}, {}
for k, v in sorted(c.items()):
    if via.search(k): continue
    if isinstance(v, list) and len(v) == n: fil[k] = v[0]
    else: base[k] = v
open('src/profilo-ks1.js', 'w').write('// Impostazioni di sistema della Kobra S1 (0.20mm Standard, Anycubic PLA) da scrivere nei 3MF coi piatti (generato da tools/make-profilo.py).\n// fil = valori che si ripetono per ogni filamento.\nwindow.SPLAB_KS1 = ' + json.dumps({'base': base, 'fil': fil}, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(base), len(fil))
