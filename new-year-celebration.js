function createNewYearCelebration(stage, options = {}) {
  const label = options.label || '年越しカウントダウン';
  const ariaLabel = options.aria || (y => `Happy New Year !! ${y}年の年越しを祝うアニメーション`);
  const ctx = stage.getContext('2d');
  const duration = 6.9;
  let width;
  let height;
  let center;
  let compact;
  let year;
  let frame;
  let started;
  let intro;
  const portrait = matchMedia('(max-width: 640px) and (orientation: portrait)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const tau = 2 * Math.PI;
  const colors = ['#ffd372','#fff2b5','#f593b6','#8edcae','#85ccfa','#ad9fff','#f6a075'];
  const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
  const out = x => 1 - (1 - clamp(x)) ** 3;
  const overshoot = x => {
    const q = clamp(x) - 1;
    return 1 + 2.55*q*q*q + 1.55*q*q;
  };

  let seed = 1701227;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const stars = Array.from({length: 115}, () => [random(), random(), 0.3 + random()*1.5, random()*tau]);
  const confetti = Array.from({length: 186}, (_, index) => {
    const angle = random() * tau;
    const speed = 95 + random() * 560;
    return {
      x: index % 3 === 0 ? 0.5 : index % 3 === 1 ? 0.22 : 0.78,
      y: index % 3 === 0 ? 189 : 376,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 225,
      size: 2 + random()*8, spin: (random() - 0.5)*12,
      delay: random()*0.38, color: colors[index % colors.length]
    };
  });
  const streamers = Array.from({length: 21}, (_, index) => {
    const a = (index / 20 - 0.5) * 2.82;
    return {vx: Math.sin(a)*(280 + random()*560), vy: -Math.cos(a)*(350 + random()*180), phase: random()*tau, color: colors[index % colors.length]};
  });
  const fireworks = [[0.17,238,0.13,0],[0.82,208,0.43,3],[0.16,574,0.87,2],[0.86,492,1.51,4],[0.28,152,2.45,5],[0.75,180,2.8,1],[0.16,366,3.7,3],[0.84,352,4.13,2]];

  function line(points) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (const [x,y] of points.slice(1)) ctx.lineTo(x,y);
    ctx.stroke();
  }

  function spark(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x-r, y);
    ctx.quadraticCurveTo(x-2, y-2, x, y-r);
    ctx.quadraticCurveTo(x+2, y-2, x+r, y);
    ctx.quadraticCurveTo(x+2, y+2, x, y+r);
    ctx.quadraticCurveTo(x-2, y+2, x-r, y);
    ctx.fill();
  }

  function drawSky(t, p) {
    ctx.fillStyle = '#0a0e1c';
    ctx.fillRect(0, 0, width, height);
    const wash = ctx.createRadialGradient(center, height*0.45, 15, center, height*0.48, width*0.57);
    wash.addColorStop(0, '#2a2641');
    wash.addColorStop(0.53, '#161a31');
    wash.addColorStop(1, '#090d19');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    for (const [x,y,r,phase] of stars) {
      ctx.globalAlpha = 0.1 + 0.35 * (1 + Math.cos(t * 1.6 + phase)) / 2;
      ctx.fillStyle = '#c1a9db';
      ctx.beginPath();
      ctx.arc(x*width,y*height,r,0,tau);
      ctx.fill();
    }
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = '#49435a';
    ctx.lineWidth = 1;
    line([[40,92],[width-40,92]]);
    ctx.fillStyle = '#f1e8d6';
    ctx.font = '800 24px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText('TimerTrain', 42, 64);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#bec1d8';
    ctx.font = '500 17px system-ui';
    ctx.fillText(label, width-42, 63);
    if (p >= 0 && p < 0.65) {
      const light = ctx.createRadialGradient(center,200,0,center,200,360);
      light.addColorStop(0, `rgba(255,218,143,${0.6 * (1 - p/0.65)})`);
      light.addColorStop(1,'rgba(255,162,77,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = light;
      ctx.fillRect(0,0,width,height);
    }
    ctx.restore();
  }

  function countdown(t) {
    ctx.save();
    ctx.translate(center,height*0.54);
    ctx.textAlign = 'center';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#4b4661';
    ctx.beginPath();
    ctx.arc(0,0,183,0,tau);
    ctx.stroke();
    ctx.strokeStyle = '#e5b875';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0,0,183,-Math.PI/2-clamp(-t/1.5)*1.12,-Math.PI/2);
    ctx.stroke();
    ctx.fillStyle = '#dfc398';
    ctx.font = '500 20px system-ui';
    ctx.fillText('年越しまで あと',0,-55);
    ctx.fillStyle = '#fff1de';
    ctx.font = '680 65px system-ui';
    ctx.fillText(`00 : 00 : 0${Math.max(0, Math.ceil(-t))}`,0,32);
    ctx.fillStyle = '#b6b3cc';
    ctx.font = '500 19px system-ui';
    ctx.fillText('日本時間',0,83);
    ctx.restore();
  }

  function popBall(p) {
    const open = out(p/0.42);
    const y = compact ? 200 : 165;
    ctx.save();
    ctx.globalAlpha = 1 - out((p-5.4)/1.55);
    ctx.strokeStyle = '#b58557';
    ctx.lineWidth = 2;
    line([[center,94],[center,y-58]]);
    ctx.fillStyle = '#f7cd7d';
    ctx.beginPath();
    ctx.arc(center,y-55,5,0,tau);
    ctx.fill();
    for (const side of [-1,1]) {
      ctx.save();
      ctx.translate(center+side*open*57, y+open*28);
      ctx.rotate(side*open*0.72);
      const shell = ctx.createRadialGradient(-19,-35,0,0,0,72);
      shell.addColorStop(0,'#fff0b2');
      shell.addColorStop(0.55,'#db9955');
      shell.addColorStop(1,'#8b4a50');
      ctx.beginPath();
      ctx.arc(0,0,57,side===-1 ? Math.PI/2 : -Math.PI/2,side===-1 ? 3*Math.PI/2 : Math.PI/2);
      ctx.closePath();
      ctx.fillStyle = shell;
      ctx.fill();
      ctx.strokeStyle = '#ffdc8a';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.clip();
      ctx.strokeStyle = '#ffe7a977';
      ctx.lineWidth = 1.5;
      for (let i=-2;i<=2;i++) {
        ctx.beginPath();
        ctx.ellipse(0,0,10+Math.abs(i)*15,53,0,0,tau);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawFireworks(p) {
    ctx.save();
    for (const [column,baseline,delay,color] of fireworks) {
      const x = column*width;
      const y = baseline + (compact ? 55 : 0);
      const age = p-delay;
      if (age < 0 || age > 1.08) continue;
      ctx.globalAlpha = (1 - age/1.08)**0.7;
      ctx.strokeStyle = colors[color];
      ctx.lineWidth = 2;
      const radius = out(age/1.04)*120 + 3;
      for (let i=0;i<29;i++) {
        const angle = i/29*tau;
        const r = radius*(0.68+0.32*Math.abs(Math.cos(i*19.71)));
        const bend = age*age*46;
        line([[x+Math.cos(angle)*r*0.73,y+Math.sin(angle)*r*0.73+bend],[x+Math.cos(angle)*r,y+Math.sin(angle)*r+bend]]);
        if (i%3===0) spark(x+Math.cos(angle)*(r+7),y+Math.sin(angle)*(r+7)+bend,3,colors[color]);
      }
    }
    ctx.restore();
  }

  function drawRibbons(p) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const ribbon of streamers) {
      if (p < 0 || p > 3.5) continue;
      ctx.beginPath();
      ctx.strokeStyle = ribbon.color;
      ctx.lineWidth = 3.5;
      ctx.globalAlpha = 0.92 * (1 - out((p-1.8)/1.7));
      for (let j=0;j<=38;j++) {
        const q = Math.max(0,p - (38-j)*0.014);
        const drag = (1-Math.exp(-1.3*q))/1.3;
        const x = center + ribbon.vx*drag*(compact ? 0.74 : 1) + Math.sin(j*0.48+q*5+ribbon.phase)*12;
        const y = (compact ? 250 : 205) + ribbon.vy*drag + 145*q*q + Math.cos(j*0.51+q*4+ribbon.phase)*9;
        if(j===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
      }
      ctx.stroke();
    }
    for (const bit of confetti) {
      const q = p-bit.delay;
      if (q < 0 || q > 4.1) continue;
      const drag = (1-Math.exp(-0.9*q))/0.9;
      const x = bit.x*width + bit.vx*drag + Math.sin(q*5+bit.spin)*12;
      const y = bit.y + bit.vy*drag + 105*q*q;
      if (x < -20 || x > width+20 || y > height+20) continue;
      ctx.save();
      ctx.globalAlpha = 0.92*(1-out((q-2.5)/1.6));
      ctx.translate(x,y);
      ctx.rotate(q*bit.spin);
      ctx.scale(0.16+0.84*Math.abs(Math.sin(q*7+bit.spin)),1);
      ctx.fillStyle = bit.color;
      ctx.fillRect(-bit.size/2,-bit.size,bit.size,bit.size*1.8);
      ctx.restore();
    }
    ctx.restore();
  }

  function balloon(number, x, y, tilt, palette, p) {
    ctx.save();
    ctx.translate(x,y);
    if (compact) ctx.scale(0.88, 0.88);
    ctx.rotate(tilt);
    ctx.strokeStyle = palette[1];
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(1,49);
    ctx.bezierCurveTo(-26,84,24+13*Math.sin(p*2),104,3,141);
    ctx.stroke();
    const foil = ctx.createLinearGradient(-32,-110,44,48);
    for (const [i,stop] of [0,0.27,0.44,0.63,0.81,1].entries()) foil.addColorStop(stop,palette[i]);
    ctx.font = '950 186px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.shadowColor = '#0a0712';
    ctx.shadowBlur = 15;
    ctx.lineWidth = 9;
    ctx.strokeStyle = palette[5];
    ctx.strokeText(number,0,-10);
    ctx.shadowBlur = 0;
    ctx.fillStyle = foil;
    ctx.fillText(number,0,-10);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#fff2d390';
    ctx.strokeText(number,0,-10);
    ctx.restore();
  }

  function drawBalloons(p) {
    const palettes = [
      ['#fff6bc','#e7ac60','#fff4aa','#f7c36e','#c0784d','#743c48'],
      ['#ffecf1','#e696ae','#ffd3db','#ed8baf','#b95e93','#6e3a69'],
      ['#f7f1cc','#81ccb8','#d6ffe6','#92d9bf','#589994','#345e6c'],
      ['#fff0a3','#e4a367','#fff3ba','#eeb36e','#ba754e','#743c48']
    ];
    for (const [i,number] of [...String(year)].entries()) {
      const age = p-0.28-i*0.14;
      if (age < 0) continue;
      const lift = overshoot(age/1.02);
      const x = center + (i-1.5)*(compact ? 129 : 140) + Math.sin(p*1.7+i)*8;
      const y = (compact ? 647 : 516) + (1-lift)*430 + Math.sin(p*2.4+i)*8;
      balloon(number,x,y,[-0.16,0.06,-0.06,0.15][i]+Math.sin(p*1.9+i)*0.035,palettes[i],p);
    }
  }

  function drawGreeting(p) {
    const z = clamp(p/0.52);
    const size = 0.66 + overshoot(z)*0.34;
    ctx.save();
    ctx.globalAlpha = out(z);
    ctx.translate(center,(compact ? 365 : 349) + 51*(1-out(z)));
    ctx.scale(size,size);
    const light = ctx.createLinearGradient(0,-65,0,26);
    light.addColorStop(0,'#fff6d1');
    light.addColorStop(1,'#f3b879');
    ctx.textAlign = 'center';
    ctx.font = 'italic 700 92px Georgia, serif';
    ctx.shadowColor = '#110b30';
    ctx.shadowBlur = 20;
    ctx.fillStyle = light;
    if (compact) {
      ctx.fillText('Happy',0,0);
      ctx.fillText('New Year !!',0,94);
    } else {
      ctx.fillText('Happy New Year !!',0,0);
    }
    ctx.shadowBlur = 0;
    spark(compact ? -217 : -429,-14,14,'#ffd985');
    spark(compact ? 248 : 426,-49,12,'#ffd985');
    ctx.restore();
  }

  const flights = [[0.68,2.92,1,600,226,'#f5d090'],[1.31,3.46,-1,426,602,'#c1dcfd'],[2.48,3.52,1,748,514,'#f5b1cc']];
  function drawPlanes(p) {
    ctx.save();
    for (const [start,travel,side,y0,y1,color] of flights) {
      const f = (p-start)/travel;
      if (f < 0 || f > 1.04) continue;
      const point = q => [center + side*width*(q-0.5)*1.2, y0+(y1-y0)*q - Math.sin(Math.PI*q)*134 + (compact ? 90 : 0)];
      const [x,y] = point(f);
      const [nx,ny] = point(f+0.01);
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      ctx.setLineDash([4,11]);
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.62;
      line(Array.from({length:19},(_,i) => point(f-0.017*(19-i))));
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(Math.atan2(ny-y,nx-x));
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(44,0);
      ctx.quadraticCurveTo(31,-8,10,-6);
      for (const [a,b] of [[-3,-7],[-17,-30],[-28,-30],[-22,-7],[-35,-8],[-42,-18],[-49,-17],[-45,0],[-49,17],[-42,18],[-35,8],[-22,7],[-28,30],[-17,30],[-3,7],[10,6]]) ctx.lineTo(a,b);
      ctx.quadraticCurveTo(31,8,44,0);
      ctx.closePath();
      ctx.fillStyle = '#fcf3e1';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#a9829a';
      ctx.lineWidth = 1.3;
      line([[28,-2],[16,-2],[-25,-2]]);
      ctx.restore();
    }
    ctx.restore();
  }

  function scene(time) {
    const p = clamp(time,-1.5,duration);
    drawSky(p+1.5,p);
    if(p < 0) countdown(p);
    if(p >= 0) drawFireworks(p);
    popBall(p);
    if(p < 0) return;
    drawRibbons(p);
    drawBalloons(p);
    drawGreeting(p);
    drawPlanes(p);
  }

  function fit() {
    compact = portrait.matches;
    width = compact ? 760 : 1280;
    height = compact ? 890 : 800;
    center = width/2;
    stage.width = width;
    stage.height = height;
  }

  function tick(now) {
    const elapsed = (now-started)/1000 - intro;
    scene(elapsed);
    if (elapsed < duration) frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
  }

  function play(displayYear, showCountdown = false) {
    stop();
    year = displayYear;
    intro = showCountdown ? 1.5 : 0;
    fit();
    stage.setAttribute('aria-label', ariaLabel(year));
    if (reducedMotion.matches) {
      scene(2.25);
      return;
    }
    started = performance.now();
    tick(started);
  }

  portrait.addEventListener('change', () => {
    if (!year || !stage.getClientRects().length) return;
    fit();
    scene(reducedMotion.matches ? 2.25 : (performance.now()-started)/1000 - intro);
  });

  return {play,stop};
}
