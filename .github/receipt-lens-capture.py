"""Create an explicitly still-state, captioned explainer from the exact public app."""
import base64, hashlib, http.server, json, os, pathlib, shutil, socket, struct
import subprocess, tempfile, threading, time, urllib.request

BASE = '296b825aac24c1ff36cfd8bcb3855a1be9f559b2'
SHA = '3d58407bf841ff9f7a9e600e369f5722c35e421c0ab5ef2107f222c2ba2d8288'
BLOB = 'e834ba0180a7deb6f672ce5d3edc715a91621c9b'
SOURCE = pathlib.Path('index.html').read_bytes()
assert len(SOURCE) == 6048 and hashlib.sha256(SOURCE).hexdigest() == SHA, 'Source changed'
assert hashlib.sha1(b'blob 6048\x00' + SOURCE).hexdigest() == BLOB

def command(args, **kw):
    return subprocess.run(args, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, **kw).stdout

def tool(name):
    path = shutil.which(name)
    if not path: raise RuntimeError(f'Required preinstalled tool missing: {name}')
    return path

chrome = tool('google-chrome')
driver_bin = tool('chromedriver')
ffmpeg, ffprobe = tool('ffmpeg'), tool('ffprobe')
font = pathlib.Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')
assert font.is_file(), 'Caption font missing'
assert b'drawtext' in command([ffmpeg, '-hide_banner', '-filters']), 'drawtext unavailable'
assert b'libx264' in command([ffmpeg, '-hide_banner', '-encoders']), 'H264 encoder unavailable'
versions = {n: command([p, '--version' if n != 'ffmpeg' else '-version']).decode().splitlines()[0] for n,p in [('chrome',chrome),('chromedriver',driver_bin),('ffmpeg',ffmpeg)]}
OUT = pathlib.Path('receipt-capture-output')
OUT.mkdir(exist_ok=False)
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()

class App(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path in ('/', '/index.html'):
            self.send_response(200); self.send_header('Content-Type','text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(SOURCE))); self.end_headers(); self.wfile.write(SOURCE)
        else:
            self.send_response(204 if self.path == '/favicon.ico' else 404); self.end_headers()
    def log_message(self, *_): pass

server = http.server.ThreadingHTTPServer(('127.0.0.1',0), App)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/'
with socket.socket() as sock:
    sock.bind(('127.0.0.1',0)); port = sock.getsockname()[1]
endpoint = f'http://127.0.0.1:{port}'
client = urllib.request.build_opener(urllib.request.ProxyHandler({}))
def request(method, path, data=None):
    req = urllib.request.Request(endpoint+path, method=method,
        data=json.dumps(data).encode() if data is not None else None,
        headers={'Content-Type':'application/json'})
    with client.open(req, timeout=20) as res:
        return json.load(res)['value']

def wait_for(fn, timeout=12):
    deadline=time.monotonic()+timeout
    while time.monotonic()<deadline:
        value=fn()
        if value: return value
        time.sleep(.1)
    raise RuntimeError('Expected browser state not reached')

shots=[]; sid=None; driver=None
try:
    driver=subprocess.Popen([driver_bin, f'--port={port}', '--allowed-ips=127.0.0.1'],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    def ready():
        if driver.poll() is not None: raise RuntimeError('ChromeDriver exited')
        try: return request('GET','/status').get('ready')
        except OSError: return False
    wait_for(ready)
    config={'capabilities':{'alwaysMatch':{'browserName':'chrome',
        'goog:chromeOptions':{'binary':chrome,'args':['--headless=new','--window-size=1280,1050','--force-device-scale-factor=1','--disable-background-networking','--disable-sync','--no-first-run']},
        'goog:loggingPrefs':{'browser':'ALL'}}}}
    created=request('POST','/session',config); sid=created['sessionId']; root='/session/'+sid
    def call(method, path, data=None): return request(method,root+path,data)
    def inspect(script): return call('POST','/execute/sync',{'script':script,'args':[]})
    def element(selector):
        item=call('POST','/element',{'using':'css selector','value':selector})
        return '/element/'+item['element-6066-11e4-a52e-4f735466cecf']
    def input_value(name, value):
        el=element('input[name='+name+']')
        call('POST',el+'/clear',{})
        call('POST',el+'/value',{'text':str(value)})
    def snapshot():
        return inspect("return {title:document.title,ready:document.readyState, effect:document.querySelector('#effect').innerText, units:document.querySelector('#units').innerText,sticker:document.querySelector('#sticker').innerText,threshold:document.querySelector('#threshold').innerText,fields:Object.fromEntries([...document.querySelectorAll('input')].map(e=>[e.name,{value:e.value,invalid:e.getAttribute('aria-invalid'),describedby:e.getAttribute('aria-describedby')}])),viewport:[innerWidth,innerHeight,devicePixelRatio],scroll:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],url:location.href};")
    def capture(label, duration, caption, expect):
        state=wait_for(lambda: (s if expect(s:=snapshot()) else None))
        assert state['title']=='Receipt Lens' and state['ready']=='complete' and state['url']==url
        assert state['viewport'][2]==1 and state['scroll'][0]<=state['viewport'][0] and state['scroll'][1]<=state['viewport'][1], 'App not entirely visible'
        assert state['viewport'][0]>=1000, 'Viewport too narrow'
        png=base64.b64decode(call('GET','/screenshot'),validate=True)
        assert png[:8]==b'\x89PNG\r\n\x1a\n'
        wh=struct.unpack('>II',png[16:24]); assert list(wh)==state['viewport'][:2]
        p=OUT/(label+'.png'); p.write_bytes(png)
        assert snapshot()==state, 'State drift during capture'
        # Do not retain internal loopback URL in deliverable manifest.
        state.pop('url')
        shots.append({'label':label,'duration':duration,'caption':caption,'state':state,
                      'file':p.name,'bytes':p.stat().st_size,'sha256':sha(p),'pixel_size':list(wh)})
    def inputs(s, bp, bw):
        return [s['fields'][k]['value'] for k in ('aPrice','aWeight','bPrice','bWeight')]==['400','500',str(bp),str(bw)]
    def default(s):
        return inputs(s,400,400) and s['effect']=='25% more for the same amount' and '$0.80 per 100 g' in s['units'] and '$1.00 per 100 g' in s['units'] and '$3.20 sticker' in s['threshold'] and all(not f['invalid'] for f in s['fields'].values())
    call('POST','/url',{'url':url})
    capture('01-compare',10,'1 / Same sticker, less product\n$4 buys 500 g before, 400 g after: 25% more per 100 g.',default)
    input_value('bPrice',320)
    capture('02-equality',10,'2 / Find the matching price\nAt 400 g, $3.20 matches the earlier $0.80 per 100 g.',lambda s:inputs(s,320,400) and s['effect']=='Same cost for the same amount' and s['units'].count('$0.80 per 100 g')==2 and '$3.20 sticker' in s['threshold'])
    input_value('bWeight',333); input_value('bPrice',266)
    capture('03-whole-cent-lower',11,'3 / The lower whole-cent sticker\nAt 333 g, $2.66 costs 0.1502% less per 100 g.',lambda s:inputs(s,266,333) and s['effect']=='0.1502% less for the same amount' and '$0.798799 per 100 g' in s['units'] and '$2.66 is lower' in s['threshold'] and '$2.67 is higher' in s['threshold'])
    input_value('bPrice',267)
    capture('04-whole-cent-higher',11,'4 / One cent reverses the comparison\nAt 333 g, $2.67 costs 0.2252% more; no whole-cent match.',lambda s:inputs(s,267,333) and s['effect']=='0.2252% more for the same amount' and '$0.801802 per 100 g' in s['units'] and '$2.66 is lower' in s['threshold'] and '$2.67 is higher' in s['threshold'])
    input_value('bPrice',10000001)
    capture('05-invalid',10,'5 / Refuse out-of-range input\nThe example reports unavailable, not a misleading price.',lambda s:inputs(s,10000001,333) and s['effect']=='Comparison unavailable' and 'Check Later price.' in s['units'] and s['fields']['bPrice']['invalid']=='true' and s['fields']['bPrice']['describedby']=='units' and s['sticker']==s['threshold']=='')
    call('POST',element('button[type=reset]')+'/click',{})
    capture('06-reset',10,'6 / Restore the original fictional receipts\nCompare cost for the same quantity, not just the sticker.',default)
    errors=[l for l in call('POST','/log',{'type':'browser'}) if l.get('level')=='SEVERE']
    assert not errors, f'Browser errors: {errors}'
finally:
    if sid:
        try: request('DELETE','/session/'+sid)
        except Exception: pass
    if driver:
        driver.terminate()
        try: driver.wait(timeout=5)
        except subprocess.TimeoutExpired: driver.kill(); driver.wait()
    server.shutdown(); server.server_close()

assert len(shots)==6
assert len({tuple(s['pixel_size']) for s in shots})==1
workdir=OUT.resolve()
with tempfile.TemporaryDirectory(prefix='receipt-caption-') as tmp:
    tmp=pathlib.Path(tmp)
    clips=[]
    for i,s in enumerate(shots):
        caption=tmp/f'caption-{i}.txt'; caption.write_text(s['caption'],encoding='utf-8')
        clip=tmp/f'clip-{i}.mp4'; clips.append(clip)
        # Fixed, separate caption band; never cover or change captured UI pixels.
        vf=f"pad=ceil(iw/2)*2:ceil(ih/2)*2+112:0:0:color=0x102a21,drawtext=fontfile={font}:textfile={caption.name}:expansion=none:fontcolor=white:fontsize=24:line_spacing=9:x=(w-tw)/2:y=h-94"
        command([ffmpeg,'-v','error','-nostdin','-y','-loop','1','-framerate','30','-i',str(workdir/s['file']),'-t',str(s['duration']),'-vf',vf,'-c:v','libx264','-preset','fast','-crf','24','-pix_fmt','yuv420p','-threads','2','-maxrate','1M','-bufsize','2M','-an',str(clip)],cwd=tmp)
    playlist=tmp/'clips.txt'; playlist.write_text(''.join(f"file '{p.name}'\n" for p in clips),encoding='utf-8')
    video=workdir/'receipt-lens-captioned.mp4'
    command([ffmpeg,'-v','error','-nostdin','-f','concat','-safe','1','-i',str(playlist),'-c','copy','-movflags','+faststart','-an',str(video)],cwd=tmp)
    command([ffmpeg,'-v','error','-xerror','-i',str(video),'-f','null','-'])
    probe=json.loads(command([ffprobe,'-v','error','-show_format','-show_streams','-of','json',str(video)]))
    streams=probe['streams']; assert len(streams)==1 and streams[0]['codec_name']=='h264' and streams[0]['codec_type']=='video' and streams[0]['pix_fmt']=='yuv420p'
    duration=float(probe['format']['duration']); assert abs(duration-62)<.25, duration
    # Keep only the actual screenshots+video+manifest, not temporary clips.
manifest={'kind':'Six actual application screenshots, assembled as a silent captioned still-state explainer; not continuous footage',
          'source_baseline_commit':BASE,'source_git_blob':BLOB,'source_sha256':SHA,'source_bytes':len(SOURCE),
          'workflow_commit':os.environ.get('GITHUB_SHA','local-unfiled'),'tools':versions,
          'browser_severe_errors':0,'scenes':shots,'clip':{'file':video.name,'sha256':sha(video),'bytes':video.stat().st_size,'duration_seconds':duration,'codec':streams[0]['codec_name'],'pixel_format':streams[0]['pix_fmt'],'width':streams[0]['width'],'height':streams[0]['height'],'audio_streams':0,'full_decode':'passed'}}
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
assert sum(p.stat().st_size for p in OUT.iterdir() if p.is_file())<=10_000_000, 'Artifact exceeds 10 MB'
print('Verified 6 exact states, silent H264 62s and <=10 MB. Independent visual review still required.')
