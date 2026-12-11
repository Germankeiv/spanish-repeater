(() => {
  const $ = (id) => document.getElementById(id);
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const guidedPhrases = [
    ["Hola, ¿cómo estás?", "Hello, how are you?"],
    ["Me llamo María.", "My name is María."],
    ["¿Dónde está la estación?", "Where is the station?"],
    ["Quisiera un vaso de agua, por favor.", "I would like a glass of water, please."],
    ["No entiendo. ¿Puede repetirlo?", "I don't understand. Can you repeat it?"],
    ["Estoy aprendiendo español.", "I am learning Spanish."],
    ["¿Cuánto cuesta esto?", "How much does this cost?"],
    ["Muchas gracias por tu ayuda.", "Thank you very much for your help."],
    ["Me gusta escuchar música.", "I like listening to music."],
    ["Mañana vamos a la playa.", "Tomorrow we are going to the beach."],
    ["¿A qué hora empieza la película?", "What time does the movie start?"],
    ["Hasta luego. Que tengas un buen día.", "See you later. Have a good day."]
  ];
  const defaults = {mode:"echo",voice:"female",language:"es-MX",speed:1,volume:.8,autoRepeat:true};
  let settings = {...defaults};
  try { settings = {...defaults,...JSON.parse(localStorage.getItem("gkSpanishSettings") || "{}")}; } catch {}
  let recognition = null, running = false, micEnabled = true, speaking = false, phase = "source";
  let target = "", targetTranslation = "", guidedIndex = 0, attempts = 0, completed = 0, totalAttempts = 0, correctAttempts = 0;
  let lastFinal = "", lastFinalAt = 0, restartTimer = null, speakToken = 0, audioContext = null;
  const completedSet = new Set();

  function save() {
    try {
      localStorage.setItem("gkSpanishSettings", JSON.stringify(settings));
      localStorage.setItem("gkSpanishProgress", JSON.stringify({completed,totalAttempts,correctAttempts,attempts,guidedIndex}));
    } catch {}
  }
  try {
    const p = JSON.parse(localStorage.getItem("gkSpanishProgress") || "{}");
    completed = Number(p.completed)||0; totalAttempts=Number(p.totalAttempts)||0; correctAttempts=Number(p.correctAttempts)||0; attempts=Number(p.attempts)||0; guidedIndex=Number(p.guidedIndex)||0;
  } catch {}
  function updateStats() {
    $("completedCount").textContent = completed;
    $("attemptCount").textContent = totalAttempts;
    $("accuracyCount").textContent = totalAttempts ? Math.round(correctAttempts / totalAttempts * 100) + "%" : "—";
  }
  function status(text, active=false) {
    $("statusLine").innerHTML = '<span class="status-dot"></span> ' + text;
    $("statusLine").classList.toggle("active",active);
  }
  function feedback(text,kind="") {
    $("feedbackText").textContent = text;
    $("feedback").className = "feedback" + (kind ? " " + kind : "");
  }
  function activity(kind) {
    $("listeningOrb").classList.toggle("listening",kind==="listening");
    $("listeningOrb").classList.toggle("speaking",kind==="speaking");
    $("waveform").classList.toggle("active",kind==="listening" || kind==="speaking");
    $("micGlyph").textContent = kind==="listening" ? "⌁" : kind==="speaking" ? "◖" : "♫";
  }
  function setPhrase(text,translation="",label="YOUR PHRASE") {
    $("phraseText").textContent = text || "Esperando una frase…";
    $("translationText").textContent = translation;
    $("phraseLabel").textContent = label;
  }
  function refreshButtons() {
    $("startButton").innerHTML = running ? "<span>●</span> Practice active" : "<span>▶</span> Start Practice";
    $("startButton").disabled = running;
    $("pauseButton").disabled = !running;
    $("pauseButton").textContent = running ? "Ⅱ Pause" : "Ⅱ Paused";
    $("repeatButton").disabled = !target;
    $("micButton").textContent = micEnabled ? "🎙 Mic on" : "🎙 Mic off";
    $("micButton").setAttribute("aria-pressed",String(micEnabled));
    $("sessionPill").textContent = running ? "LIVE" : "READY";
    $("sessionPill").classList.toggle("active",running);
  }
  function saveSettings() {
    save();
    $("voiceTitle").textContent = "Spanish · " + (settings.voice==="female" ? "Female" : "Male");
    $("voiceDescription").textContent = settings.language==="es-ES" ? "Spain Spanish voice, when available" : "Latin American Spanish, when available";
    $("voiceSelect").value=settings.voice; $("languageSelect").value=settings.language;
    $("speedRange").value=settings.speed; $("volumeRange").value=settings.volume;
    $("autoRepeat").checked=settings.autoRepeat;
    $("speedValue").textContent=(settings.speed===1?"Normal":settings.speed<1?"Slower":"Faster")+" · "+Number(settings.speed).toFixed(2)+"×";
    $("volumeValue").textContent=Math.round(settings.volume*100)+"%";
    document.querySelectorAll(".voice-choice").forEach(b=>b.classList.toggle("active",b.dataset.voice===settings.voice));
    document.querySelectorAll(".mode-button").forEach(b=>b.classList.toggle("active",b.dataset.mode===settings.mode));
    $("modeDescription").textContent=settings.mode==="echo" ? "Play or speak a Spanish phrase. I’ll repeat it, then listen for your turn." : settings.mode==="guided" ? "I’ll say a practice phrase. Repeat it aloud to move to the next one." : "Speak naturally in Spanish. I’ll repeat every phrase or question I hear in your coach’s voice.";
    $("exerciseLabel").textContent=settings.mode==="echo"?"LISTEN & REPEAT":settings.mode==="guided"?"GUIDED SPEAKING EXERCISE":"LIVE SPANISH ECHO";
    updateStats();
  }
  function availableVoices() { return window.speechSynthesis ? speechSynthesis.getVoices().filter(v=>/^es(-|_)/i.test(v.lang)) : []; }
  function chooseVoice() {
    const voices=availableVoices(); if(!voices.length) return null;
    const preferredLang=settings.language.toLowerCase();
    const langVoices=voices.filter(v=>v.lang.toLowerCase()===preferredLang);
    const pool=langVoices.length?langVoices:voices;
    const clues=settings.voice==="female"?/female|woman|lucia|monica|paulina|helena|sabina|marisol|sofia|zira/i:/male|man|jorge|diego|carlos|juan|pablo|raul|miguel|enrique/i;
    return pool.find(v=>clues.test(v.name)) || pool.find(v=>/natural|enhanced|premium/i.test(v.name)) || pool[0];
  }
  function speak(text,callback) {
    if(!text)return;
    if(!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      speaking=false;feedback("This browser cannot play spoken audio. Try an updated browser with speech voices installed.","bad");status("Voice playback unavailable");return;
    }
    if(Number(settings.volume)<=0) {
      speaking=false;feedback("Coach volume is set to 0%. Open settings and raise Coach volume.","bad");status("Coach volume is muted");return;
    }

    speaking=true;activity("speaking");status("Starting Spanish audio…",true);
    if(recognition){try{recognition.stop();}catch{}}
    const token=++speakToken, synth=window.speechSynthesis;
    const allVoices=synth.getVoices();
    const spanish=allVoices.filter(v=>/^es([_-]|$)/i.test(v.lang));
    const preferredLang=(settings.language||"es-MX").toLowerCase();
    const exact=spanish.filter(v=>v.lang.toLowerCase()===preferredLang);
    const pool=exact.length?exact:spanish;
    const genderClues=settings.voice==="female"
      ?/female|woman|lucia|monica|paulina|helena|sabina|marisol|sofia|zira/i
      :/male|man|jorge|diego|carlos|juan|pablo|raul|miguel|enrique/i;
    const ranked=[...pool].sort((a,b)=>{
      const score=v=>(v.localService?4:0)+(genderClues.test(v.name)?2:0)+(/natural|enhanced|premium/i.test(v.name)?1:0);
      return score(b)-score(a);
    });
    const candidates=[];
    for(const voice of ranked){if(!candidates.includes(voice))candidates.push(voice);if(candidates.length>=6)break;}
    // Also test the browser's default voice and generic Spanish locale as fallbacks.
    candidates.push(null);
    const configs=candidates.map(voice=>({lang:voice?.lang||preferredLang,voice}));
    configs.push({lang:"es",voice:null});
    let index=0,finished=false,attemptTimer=null;
    const clearAttemptTimer=()=>{if(attemptTimer){clearTimeout(attemptTimer);attemptTimer=null;}};
    const finish=(error)=>{
      if(token!==speakToken||finished)return;
      finished=true;clearAttemptTimer();speaking=false;activity("idle");
      if(error){
        const currentVoices=synth.getVoices();
        const spanishVoices=currentVoices.filter(v=>/^es([_-]|$)/i.test(v.lang));
        feedback("Spanish audio could not start ("+error+"). Found "+currentVoices.length+" browser voices, including "+spanishVoices.length+" Spanish. The browser lists voices, but its speech engine is failing to play them. Try Edge Read Aloud or test this page in Chrome.","bad");
        status("Spanish voice engine unavailable");
      }
      setTimeout(()=>{if(token!==speakToken)return;if(callback)callback();if(running&&micEnabled)startRecognition();},350);
    };
    const launch=()=>{
      if(token!==speakToken||finished)return;
      clearAttemptTimer();
      if(index>=configs.length){finish("all available voice attempts failed");return;}
      const config=configs[index++];
      const utterance=new SpeechSynthesisUtterance(String(text));
      utterance.lang=config.lang;
      utterance.rate=Math.max(.5,Math.min(2,Number(settings.speed)||1));
      utterance.volume=Math.max(0,Math.min(1,Number(settings.volume)));
      if(config.voice)utterance.voice=config.voice;
      let didStart=false,settled=false;
      const retry=(reason)=>{
        if(token!==speakToken||finished||settled)return;
        settled=true;clearAttemptTimer();
        if(index<configs.length){
          try{synth.cancel();}catch{}
          setTimeout(launch,220);
        } else finish(reason||"synthesis failed");
      };
      utterance.onstart=()=>{
        if(token!==speakToken||finished)return;
        didStart=true;clearAttemptTimer();status("Coach is speaking…",true);activity("speaking");feedback("Playing Spanish audio…");
      };
      utterance.onend=()=>{
        if(token!==speakToken||finished||settled)return;
        settled=true;finish(null);
      };
      utterance.onerror=(event)=>{
        if(token!==speakToken||finished||settled)return;
        retry(event.error||"synthesis error");
      };
      try{
        try{synth.cancel();}catch{}
        synth.resume();
        synth.speak(utterance);
        attemptTimer=setTimeout(()=>{
          if(token!==speakToken||finished||settled||didStart)return;
          if(!synth.speaking&&!synth.pending)retry("voice did not start");
        },4000);
      }catch(error){retry(error&&error.name?error.name:"playback exception");}
    };
    launch();
  }
  function playSignal(correct) {
    try {
      const AudioCtx=window.AudioContext||window.webkitAudioContext; if(!AudioCtx)return;
      audioContext=audioContext||new AudioCtx(); if(audioContext.state==="suspended")audioContext.resume();
      const notes=correct?[520,440,360]:[245,190];
      notes.forEach((hz,i)=>{
        const osc=audioContext.createOscillator(), gain=audioContext.createGain();
        osc.type="sine"; osc.frequency.value=hz;
        const start=audioContext.currentTime+i*.19;
        gain.gain.setValueAtTime(0,start); gain.gain.linearRampToValueAtTime(.16,start+.025); gain.gain.exponentialRampToValueAtTime(.001,start+.17);
        osc.connect(gain); gain.connect(audioContext.destination); osc.start(start); osc.stop(start+.18);
      });
    } catch {}
  }
  function normalize(s) {
    return (s||"").toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[¿?¡!.,;:¡!'"“”‘’()]/g," ").replace(/[^a-z0-9ñ\s]/gi," ").replace(/\s+/g," ").trim();
  }
  function similarity(a,b) {
    const x=normalize(a).split(" ").filter(Boolean), y=normalize(b).split(" ").filter(Boolean);
    if(!x.length||!y.length)return 0;
    const dp=Array.from({length:x.length+1},(_,i)=>Array.from({length:y.length+1},(_,j)=>i===0?j:j===0?i:0));
    for(let i=1;i<=x.length;i++)for(let j=1;j<=y.length;j++)dp[i][j]=Math.min(dp[i-1][j]+1,dp[i][j-1]+1,dp[i-1][j-1]+(x[i-1]===y[j-1]?0:1));
    const distance=dp[x.length][y.length], max=Math.max(x.length,y.length);
    return 1-distance/max;
  }
  function handlePhrase(text) {
    const clean=(text||"").trim(); if(!clean)return;
    const now=Date.now();
    if(normalize(clean)===normalize(lastFinal) && now-lastFinalAt<1200)return;
    lastFinal=clean; lastFinalAt=now;
    $("heardText").textContent=clean;
    $("liveTranscript").textContent=clean;
    if(settings.mode==="repeatBack") {
      target=clean;
      setPhrase(clean,"Repeated exactly as heard — no translation or answer.","I HEARD YOU SAY");
      feedback("Repeating your Spanish in your coach’s voice…");
      speak(clean,()=>{if(running){status("Listening for the next Spanish phrase…",true);feedback("Keep speaking. I’ll echo the next phrase automatically.");}});
      return;
    }
    if(phase==="source" && settings.mode==="echo") {
      target=clean; targetTranslation=""; attempts=0; phase="answer";
      setPhrase(target,"Repeat the phrase after your coach.","LISTENED PHRASE");
      feedback("I heard it. Listen to the phrase, then repeat it.", "");
      speak(target,()=>{if(running){phase="answer";status("Your turn — repeat the phrase",true);feedback("Your turn. Say the phrase clearly.");}});
      return;
    }
    if(phase==="answer" && target) {
      totalAttempts++; attempts++; save(); updateStats();
      const score=similarity(target,clean);
      if(score>=.78 || (normalize(target)===normalize(clean))) {
        completed++; correctAttempts++; completedSet.add(normalize(target)); playSignal(true);
        feedback("¡Correcto! Great job — phrase completed.","good");
        status("Correct — waiting for the next phrase",true);
        $("heardText").textContent=clean+" ✓";
        const finishedTarget=target; target=""; attempts=0; phase=settings.mode==="guided"?"next":"source";
        save(); updateStats(); refreshButtons();
        if(settings.mode==="guided") {
          guidedIndex++;
          if(guidedIndex>=guidedPhrases.length){running=false;status("Exercise complete");feedback("¡Excelente! You completed the guided exercise.","good");activity("idle");refreshButtons();save();return;}
          setTimeout(()=>{if(!running)return;startGuidedPhrase();},1450);
        } else {
          setPhrase("Esperando una frase nueva…","The coach is ready for the next Spanish phrase.","NEXT PHRASE");
        }
      } else {
        playSignal(false);
        feedback("Not quite — listen once more and try again.","bad");
        status("Try again — listening for your repetition",true);
        if(settings.autoRepeat) setTimeout(()=>{if(running && target)speak(target,()=>status("Your turn — try again",true));},500);
      }
    }
  }
  function startRecognition() {
    if(!running || !micEnabled || speaking || !Recognition)return;
    clearTimeout(restartTimer);
    if(!recognition) {
      recognition=new Recognition();
      recognition.continuous=true; recognition.interimResults=true; recognition.maxAlternatives=3;
      recognition.onresult=(event)=>{
        let finalText="", interimText="";
        for(let i=event.resultIndex;i<event.results.length;i++){
          const result=event.results[i];
          const best=Array.from(result).sort((a,b)=>(b.confidence||0)-(a.confidence||0))[0];
          if(best && best.transcript) {
            if(result.isFinal) finalText+=best.transcript+" ";
            else interimText+=best.transcript;
          }
        }
        if(interimText.trim()) {
          $("liveTranscript").textContent=interimText.trim();
          $("transcriptLive").textContent="LISTENING…";
          $("transcriptLive").classList.add("active");
        }
        if(finalText.trim()) {
          $("liveTranscript").textContent=finalText.trim();
          $("transcriptLive").textContent="CAPTURED";
          $("transcriptLive").classList.remove("active");
          handlePhrase(finalText.trim());
        }
      };
      recognition.onerror=(event)=>{
        if(event.error==="not-allowed"||event.error==="service-not-allowed"){
          running=false;status("Microphone permission is blocked");feedback("Allow microphone access in your browser settings, then press Start Practice.","bad");refreshButtons();
        } else if(event.error==="audio-capture") {status("No microphone found");feedback("Connect or enable a microphone, then try again.","bad");}
        else if(event.error==="network") {feedback("Speech recognition needs an internet connection in this browser.","bad");}
      };
      recognition.onend=()=>{
        if(running&&micEnabled&&!speaking){restartTimer=setTimeout(()=>{try{recognition.start();}catch{}},350);}
      };
    }
    try { recognition.lang=settings.language; recognition.start(); status(phase==="answer"?"Your turn — speak now":"Listening for Spanish…",true);activity("listening"); }
    catch { /* Already starting or active; onend will restart if needed. */ }
  }
  function stopRecognition() { clearTimeout(restartTimer); if(recognition){try{recognition.stop();}catch{}}activity("idle"); }
  function startGuidedPhrase() {
    const item=guidedPhrases[guidedIndex]; if(!item)return;
    target=item[0];targetTranslation=item[1];phase="answer";attempts=0;
    setPhrase(target,targetTranslation,"REPEAT THIS PHRASE");
    feedback("Listen to your coach, then repeat the Spanish phrase.");
    speak(target,()=>status("Your turn — repeat the phrase",true));
  }
  function startPractice() {
    if(!Recognition) {
      status("Speech recognition unavailable");
      feedback("This browser does not support automatic speech recognition. Try the latest Chrome or Edge, or use the typed practice box below.","bad");
      $("manualFallback").hidden=false;return;
    }
    if(!window.isSecureContext) {feedback("Microphone access requires HTTPS. Open this site through its GitHub Pages address.","bad");return;}
    running=true;micEnabled=true;phase=settings.mode==="guided"?"next":"source";lastFinal="";lastFinalAt=0;
    $("transcriptLive").textContent="LISTENING…";$("transcriptLive").classList.add("active");
    if(settings.mode==="guided")startGuidedPhrase();
    else if(settings.mode==="repeatBack") {target="";setPhrase("Te escucho…","Speak Spanish naturally. Your coach will repeat each phrase.","LIVE REPEAT BACK");feedback("Repeat Back is on. I’ll listen and echo every Spanish phrase or question.");startRecognition();}
    else {target="";setPhrase("Esperando una frase…","Play Spanish audio or say a phrase near your microphone.","LISTEN FOR SPANISH");feedback("Listening for a new Spanish phrase. I’ll echo it, then wait for your turn.");startRecognition();}
    refreshButtons();save();
  }
  function pausePractice() {
    running=false;$("transcriptLive").textContent="Paused."; $("transcriptLive").classList.remove("active");stopRecognition();if(speechSynthesis)speechSynthesis.cancel();speaking=false;status("Practice paused");feedback("Paused. Resume whenever you’re ready.");refreshButtons();
  }
  function resumePractice() {
    if(!Recognition){startPractice();return;}running=true;refreshButtons();
    if(target && phase==="answer")speak(target,()=>status("Your turn — repeat the phrase",true));
    else startRecognition();
  }
  function repeatTarget() { if(target && running)speak(target,()=>status("Your turn — repeat the phrase",true)); }
  function restartExercise() {
    pausePractice();guidedIndex=0;target="";attempts=0;phase="source";lastFinal="";$("heardText").textContent="Waiting for audio…";
    setPhrase("Hola, ¿cómo estás?","Hello, how are you?","YOUR PHRASE WILL APPEAR HERE");feedback("Exercise reset. Press start when you’re ready.");updateStats();save();
  }
  function openSettings(){ $("settingsBackdrop").hidden=false; }
  function closeSettings(){ $("settingsBackdrop").hidden=true; }
  $("startButton").addEventListener("click",()=>running?null:startPractice());
  $("pauseButton").addEventListener("click",()=>running?pausePractice():resumePractice());
  $("repeatButton").addEventListener("click",repeatTarget);
  $("restartButton").addEventListener("click",restartExercise);
  $("micButton").addEventListener("click",()=>{
    micEnabled=!micEnabled;
    if(!micEnabled){stopRecognition();status("Microphone off");feedback("Microphone paused. Turn it back on when ready.");}
    else if(running)startRecognition();
    refreshButtons();
  });
  document.querySelectorAll(".mode-button").forEach(b=>b.addEventListener("click",()=>{
    if(running)pausePractice();settings.mode=b.dataset.mode;guidedIndex=0;target="";phase="source";
    setPhrase(settings.mode==="guided"?"Hola, ¿cómo estás?":settings.mode==="repeatBack"?"Te escucho…":"Esperando una frase…",settings.mode==="guided"?"Hello, how are you?":settings.mode==="repeatBack"?"Speak Spanish and I’ll repeat it back to you.":"Play Spanish audio or say a phrase near your microphone.",settings.mode==="guided"?"REPEAT THIS PHRASE":settings.mode==="repeatBack"?"LIVE REPEAT BACK":"LISTEN FOR SPANISH");
    feedback("Mode changed. Press start practice when you’re ready.");saveSettings();refreshButtons();
  }));
  document.querySelectorAll(".voice-choice").forEach(b=>b.addEventListener("click",()=>{settings.voice=b.dataset.voice;saveSettings();}));
  $("voiceSelect").addEventListener("change",e=>{settings.voice=e.target.value;saveSettings();});
  $("languageSelect").addEventListener("change",e=>{settings.language=e.target.value;saveSettings();if(recognition)recognition.lang=settings.language;});
  $("speedRange").addEventListener("input",e=>{settings.speed=Number(e.target.value);saveSettings();});
  $("volumeRange").addEventListener("input",e=>{settings.volume=Number(e.target.value);saveSettings();});
  $("autoRepeat").addEventListener("change",e=>{settings.autoRepeat=e.target.checked;saveSettings();});
  $("previewVoice").addEventListener("click",()=>{speak("Hola. Mucho gusto. ¿Cómo estás?");});
  $("settingsToggle").addEventListener("click",openSettings);$("openSettingsFooter").addEventListener("click",openSettings);$("settingsClose").addEventListener("click",closeSettings);
  $("settingsBackdrop").addEventListener("click",e=>{if(e.target===$("settingsBackdrop"))closeSettings();});
  document.addEventListener("keydown",e=>{if(e.key==="Escape")closeSettings();});
  $("manualFallback").addEventListener("submit",e=>{
    e.preventDefault();const value=$("manualInput").value.trim();if(!value)return;
    if(!running){running=true;phase="answer";refreshButtons();}
    if(!target){target=value;phase="answer";setPhrase(target,"Repeat this phrase aloud.","LISTENED PHRASE");speak(target);}
    else handlePhrase(value);
    $("manualInput").value="";
  });
  if(window.speechSynthesis)speechSynthesis.onvoiceschanged=()=>{};
  saveSettings();updateStats();refreshButtons();
  if(!Recognition){$("manualFallback").hidden=false;feedback("Automatic speech recognition is not available in this browser. Use Chrome or Edge for microphone practice.","bad");}
})();