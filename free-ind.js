/* Indicadores gratuitos extra (para todos), escritos en Pine y ejecutados por el motor de VORTEX.
   Aparecen en el panel de Indicadores dentro de «Gratuitos», con su categoría. */
(function (root) {
  'use strict';
  root.CCTFree = [
    {id: 'halftrend', cat: 'trend', col: '#4564ff', name: 'HalfTrend (compra / venta)', desc: 'Línea de tendencia con zona de color y etiquetas Buy / Sell en cada giro; con temporalidad, suavidad, colores y grosor editables', art: 'halftrend', kw: 'half trend buy sell señales tendencia zona canal atr', code: `//@version=5
indicator("HalfTrend", "HalfTrend", overlay=true)
gC = "Cálculo"
amp = input.int(2, "Amplitud", minval=1, maxval=100, group=gC, tooltip="Velas que mira para decidir el giro. Más alto = menos señales y más filtradas; más bajo = más señales.")
desv = input.float(2, "Desviación del canal", minval=0.1, step=0.1, group=gC, tooltip="Qué tan ancha es la zona de color (en medios ATR).")
atrLen = input.int(100, "Período del ATR", minval=1, group=gC)
suave = input.int(1, "Suavidad de la línea", minval=1, maxval=50, group=gC, tooltip="1 = línea original. Más alto = línea más redondeada. Solo cambia el dibujo: las señales salen en la misma vela.")
tfs = input.string("La del gráfico", "Temporalidad", options=["La del gráfico", "15 minutos", "30 minutos", "1 hora", "2 horas", "4 horas", "1 día", "1 semana"], group=gC, tooltip="Calcula el indicador en una temporalidad mayor que la del gráfico, usando solo velas ya cerradas (no se repinta). Si eliges una menor o igual, usa la del gráfico.")
gS = "Señales"
verS = input.bool(true, "Mostrar señales de compra y venta", group=gS)
cierre = input.bool(true, "Solo con la vela cerrada", group=gS, tooltip="La señal aparece cuando cierra la vela, así ya no desaparece. Si lo apagas sale antes, pero puede borrarse si el precio regresa.")
filtro = input.bool(false, "Solo a favor de la tendencia (EMA)", group=gS, tooltip="Compras solo con el precio arriba de la EMA y ventas solo abajo. Quita señales en contra de la tendencia.")
emaLen = input.int(100, "Período de la EMA", minval=1, group=gS)
txB = input.string("Buy", "Texto de compra", group=gS)
txS = input.string("Sell", "Texto de venta", group=gS)
tam = input.string("Pequeño", "Tamaño de la etiqueta", options=["Diminuto", "Pequeño", "Normal", "Grande"], group=gS)
gE = "Colores y línea"
cUp = input.color(#4564ff, "Color de compra", group=gE)
cDn = input.color(#df5a53, "Color de venta", group=gE)
cTx = input.color(#ffffff, "Color del texto", group=gE)
lw = input.int(2, "Grosor de la línea", minval=1, maxval=4, group=gE)
forma = input.string("Continua", "Forma de la línea", options=["Continua", "Escalonada", "Círculos", "Cruces"], group=gE, tooltip="Para rayas o puntos usa la pestaña Estilo.")
verZ = input.bool(true, "Mostrar zona de color", group=gE)
op = input.int(15, "Opacidad de la zona, %", minval=0, maxval=100, group=gE)
verP = input.bool(true, "Mostrar puntos del canal", group=gE)

half() =>
    var int tr = 0
    var int nx = 0
    var float maxLow = nz(low[1], low)
    var float minHigh = nz(high[1], high)
    var float up = 0.0
    var float dn = 0.0
    a2 = nz(ta.atr(atrLen), ta.cum(ta.tr(true)) / (bar_index + 1)) / 2
    hiP = nz(ta.highest(high, amp), high)
    loP = nz(ta.lowest(low, amp), low)
    hiMa = ta.sma(high, amp)
    loMa = ta.sma(low, amp)
    trP = nz(tr[1], tr)
    upP = up[1]
    dnP = dn[1]
    if nx == 1
        maxLow := math.max(loP, maxLow)
        if hiMa < maxLow and close < nz(low[1], low)
            tr := 1
            nx := 0
            minHigh := hiP
    else
        minHigh := math.min(hiP, minHigh)
        if loMa > minHigh and close > nz(high[1], high)
            tr := 0
            nx := 1
            maxLow := loP
    if tr == 0
        up := trP != 0 ? nz(dnP, dn) : na(upP) ? maxLow : math.max(maxLow, upP)
    else
        dn := trP != 1 ? nz(upP, up) : na(dnP) ? minHigh : math.min(minHigh, dnP)
    [tr, tr == 0 ? up : dn, a2]

[t0, l0, a0] = half()
tfSel = switch tfs
    "15 minutos" => "15"
    "30 minutos" => "30"
    "1 hora" => "60"
    "2 horas" => "120"
    "4 horas" => "240"
    "1 día" => "D"
    "1 semana" => "W"
    => timeframe.period
mayor = timeframe.in_seconds(tfSel) > timeframe.in_seconds(timeframe.period)
[t1, l1, a1] = request.security(syminfo.tickerid, mayor ? tfSel : timeframe.period, [t0[1], l0[1], a0[1]], lookahead=barmerge.lookahead_on)
t = mayor ? t1 : t0
l = mayor ? l1 : l0
a = mayor ? a1 : a0

giro = not na(t[1]) and t != t[1]
var float sm = na
sm := na(sm) or giro ? l : sm + (l - sm) * 2 / (suave + 1)
alza = t == 0
baja = t == 1
arriba = sm + desv * a
abajo = sm - desv * a

est = switch forma
    "Escalonada" => plot.style_steplinebr
    "Círculos" => plot.style_circles
    "Cruces" => plot.style_cross
    => plot.style_linebr
pB = plot(alza ? sm : na, "Línea de compra", cUp, lw, est)
pS = plot(baja ? sm : na, "Línea de venta", cDn, lw, est)
pH = plot(arriba, "Canal superior", verP ? color.new(cDn, 25) : color.new(cDn, 100), 1, plot.style_circles)
pL = plot(abajo, "Canal inferior", verP ? color.new(cUp, 25) : color.new(cUp, 100), 1, plot.style_circles)
fill(pB, pL, verZ ? color.new(cUp, 100 - op) : na, "Zona de compra")
fill(pS, pH, verZ ? color.new(cDn, 100 - op) : na, "Zona de venta")

ema = ta.ema(close, emaLen)
abierta = barstate.islast and timenow < time_close
listo = not cierre or not abierta
compra = giro and alza and listo and (not filtro or close > ema)
venta = giro and baja and listo and (not filtro or close < ema)
sz = switch tam
    "Diminuto" => size.tiny
    "Normal" => size.normal
    "Grande" => size.large
    => size.small
plotshape(verS and compra ? l - a : na, "Punto de compra", shape.circle, location.absolute, cUp, size=size.tiny)
plotshape(verS and venta ? l + a : na, "Punto de venta", shape.circle, location.absolute, cDn, size=size.tiny)
plotshape(verS and compra ? l - a * 1.3 : na, "Compra", shape.labelup, location.absolute, cUp, text=txB, textcolor=cTx, size=sz)
plotshape(verS and venta ? l + a * 1.3 : na, "Venta", shape.labeldown, location.absolute, cDn, text=txS, textcolor=cTx, size=sz)
alertcondition(compra, "HalfTrend: compra", "HalfTrend dio señal de compra")
alertcondition(venta, "HalfTrend: venta", "HalfTrend dio señal de venta")
`},
    {id: 'sma', cat: 'trend', col: '#4dd0e1', name: 'SMA', desc: 'Media móvil simple con período y fuente editables', art: 'ema20', code: `//@version=5
indicator("SMA", overlay=true)
len = input.int(50, "Período", minval=1)
src = input.source(close, "Fuente")
col = input.color(#4dd0e1, "Color")
plot(ta.sma(src, len), "SMA", col, 2)
`},
    {id: 'hma', cat: 'trend', col: '#ffb74d', name: 'Media de Hull (HMA)', desc: 'Media muy rápida y suave que reduce el retraso; cambia de color según su pendiente', art: 'ema20', code: `//@version=5
indicator("Media de Hull", "HMA", overlay=true)
len = input.int(55, "Período", minval=2)
src = input.source(close, "Fuente")
h = ta.hma(src, len)
plot(h, "HMA", h > h[1] ? color.new(#26a69a, 0) : color.new(#ef5350, 0), 2)
`},
    {id: 'golden', cat: 'trend', col: '#f5c568', name: 'Cruce dorado / de la muerte', desc: 'SMA 50 y SMA 200 con marca cuando se cruzan (cambio de tendencia de largo plazo)', art: 'cross', code: `//@version=5
indicator("Cruce dorado / de la muerte", "Golden Cross", overlay=true)
f = input.int(50, "Media rápida", minval=1)
s = input.int(200, "Media lenta", minval=2)
a = ta.sma(close, f)
b = ta.sma(close, s)
plot(a, "SMA rápida", color.new(#f5c568, 0), 2)
plot(b, "SMA lenta", color.new(#b58dff, 0), 2)
plotshape(ta.crossover(a, b), "Cruce dorado", shape.labelup, location.belowbar, color.new(#f5c568, 0), text="Dorado", textcolor=color.black, size=size.small)
plotshape(ta.crossunder(a, b), "Cruce de la muerte", shape.labeldown, location.abovebar, color.new(#ef5350, 0), text="Muerte", textcolor=color.white, size=size.small)
`},
    {id: 'pivots', cat: 'struct', col: '#90caf9', name: 'Pivotes diarios (clásicos)', desc: 'Punto pivote, resistencias R1-R3 y soportes S1-S3 del día anterior', art: 'donchian', code: `//@version=5
indicator("Pivotes diarios", "Pivotes", overlay=true)
[ph, pl, pc] = request.security(syminfo.tickerid, "D", [high[1], low[1], close[1]], lookahead=barmerge.lookahead_on)
p = (ph + pl + pc) / 3
r1 = 2 * p - pl
s1 = 2 * p - ph
r2 = p + (ph - pl)
s2 = p - (ph - pl)
r3 = ph + 2 * (p - pl)
s3 = pl - 2 * (ph - p)
nuevo = ta.change(time("D")) != 0
plot(nuevo ? na : p, "P", color.new(#f5c568, 0), 2, plot.style_linebr)
plot(nuevo ? na : r1, "R1", color.new(#ef5350, 20), 1, plot.style_linebr)
plot(nuevo ? na : r2, "R2", color.new(#ef5350, 40), 1, plot.style_linebr)
plot(nuevo ? na : r3, "R3", color.new(#ef5350, 60), 1, plot.style_linebr)
plot(nuevo ? na : s1, "S1", color.new(#26a69a, 20), 1, plot.style_linebr)
plot(nuevo ? na : s2, "S2", color.new(#26a69a, 40), 1, plot.style_linebr)
plot(nuevo ? na : s3, "S3", color.new(#26a69a, 60), 1, plot.style_linebr)
`},
    {id: 'autofib', cat: 'struct', col: '#ffd54f', name: 'Fibonacci automático', desc: 'Fibonacci entre el máximo y el mínimo recientes. Dos estilos: Clásico (sobre las velas, con fondo y tramo medido) o Lateral derecho (líneas punteadas a la derecha, sin tocar las velas)', art: 'patterns', code: `//@version=5
indicator("Fibonacci automático", "Auto Fib", overlay=true, max_lines_count=20, max_labels_count=20, max_boxes_count=12)
lb = input.int(150, "Velas a revisar", minval=20)
estilo = input.string("Clásico", "Estilo", options=["Clásico", "Lateral derecho"], tooltip="Lateral derecho: líneas punteadas que salen del lado derecho del gráfico y se detienen antes de las velas, solo con el nivel.")
fondo = input.bool(true, "Fondo entre niveles (Clásico)")
tramo = input.bool(true, "Línea del tramo medido (Clásico)")
modo = input.string("Un color por nivel", "Colores", options=["Un color por nivel", "Monocromático"])
mono = input.color(#f5c568, "Color (monocromático)")
largo = input.int(20, "Ancho de las líneas, % del gráfico (Lateral)", minval=3, maxval=70, tooltip="Como el ancho del perfil de volumen: más alto, las líneas llegan más cerca de las velas; más bajo, quedan más cortas y pegadas a la derecha.")
sep = input.int(28, "Separación de las velas en px (Lateral)", minval=0, maxval=200)
ext = input.bool(false, "Extensiones 1.272 y 1.618 (Lateral)")
hi = ta.highest(high, lb)
lo = ta.lowest(low, lb)
hiBar = ta.highestbars(high, lb)
loBar = ta.lowestbars(low, lb)
sube = loBar < hiBar
esMono = modo == "Monocromático"
var lvls = array.from(0.0, 0.236, 0.382, 0.5, 0.618, 0.65, 0.786, 1.0)
var cols = array.from(#787b86, #f23645, #ff9800, #4caf50, #089981, #00bcd4, #2962ff, #787b86)
var vivos = array.from(#9aa1ad, #ff4d5c, #ffa726, #5fe066, #00d6aa, #18e0ff, #4d7dff, #9aa1ad)
if barstate.islast and estilo == "Clásico"
    if tramo
        line.new(bar_index + loBar, lo, bar_index + hiBar, hi, color=color.new(#c3cad6, 35), width=1, style=line.style_dotted)
    for i = 0 to array.size(lvls) - 1
        f = array.get(lvls, i)
        y = sube ? hi - (hi - lo) * f : lo + (hi - lo) * f
        clave = f == 0.618 or f == 0.5 or f == 0.786 or f == 0.65
        c = esMono ? (clave ? mono : color.new(mono, 50)) : clave ? array.get(vivos, i) : color.new(array.get(cols, i), 45)
        if fondo and i < array.size(lvls) - 1
            f2 = array.get(lvls, i + 1)
            y2 = sube ? hi - (hi - lo) * f2 : lo + (hi - lo) * f2
            box.new(bar_index - lb, math.max(y, y2), bar_index + 10, math.min(y, y2), border_color=color.new(esMono ? mono : array.get(cols, i + 1), 100), bgcolor=color.new(esMono ? mono : array.get(cols, i + 1), 90))
        line.new(bar_index - lb, y, bar_index + 10, y, color=c, width=f == 0.618 ? 2 : 1, style=line.style_dashed)
        label.new(bar_index + 10, y, str.tostring(f) + " (" + str.tostring(y, format.mintick) + ")", style=label.style_label_left, color=color.new(color.black, 100), textcolor=c, size=size.small)
`},
    {id: 'volma', cat: 'volume', col: '#8294a8', name: 'Volumen con media', desc: 'Volumen por vela en panel propio con su media de 20 y marca cuando hay volumen anormal', art: 'volume', code: `//@version=5
indicator("Volumen con media", "Vol + MA", overlay=false, format=format.volume)
len = input.int(20, "Media", minval=1)
k = input.float(2.0, "Volumen anormal (× media)", minval=1)
m = ta.sma(volume, len)
plot(volume, "Volumen", close >= open ? color.new(#26a69a, 40) : color.new(#ef5350, 40), style=plot.style_columns)
plot(m, "Media", color.new(#f5c568, 0), 2)
plotshape(volume > m * k, "Anormal", shape.circle, location.top, color.new(#f5c568, 0), size=size.tiny)
`},
    {id: 'emaribbon', cat: 'trend', col: '#26c6da', name: 'Cinta de EMAs 9 / 21 / 50 / 200', desc: 'Las cuatro medias más usadas en estrategias, con relleno verde o rojo entre la 9 y la 21 según la tendencia', art: 'cross', code: `//@version=5
indicator("Cinta de EMAs 9 / 21 / 50 / 200", "EMA Ribbon", overlay=true)
a = input.int(9, "EMA 1", minval=1)
b = input.int(21, "EMA 2", minval=1)
c = input.int(50, "EMA 3", minval=1)
d = input.int(200, "EMA 4", minval=1)
e1 = ta.ema(close, a)
e2 = ta.ema(close, b)
e3 = ta.ema(close, c)
e4 = ta.ema(close, d)
p1 = plot(e1, "EMA 1", color.new(#26c6da, 0), 1)
p2 = plot(e2, "EMA 2", color.new(#ffca28, 0), 1)
plot(e3, "EMA 3", color.new(#ab47bc, 0), 2)
plot(e4, "EMA 4", color.new(#ef5350, 0), 2)
fill(p1, p2, e1 > e2 ? color.new(#26a69a, 82) : color.new(#ef5350, 82), "Relleno 9 / 21")
`},
    {id: 'utbot', cat: 'trend', col: '#26a69a', name: 'UT Bot (compra / venta)', desc: 'Stop dinámico con ATR que marca Compra y Venta cuando el precio lo cruza; de los más usados para entradas', art: 'supertrend', code: `//@version=5
indicator("UT Bot (compra / venta)", "UT Bot", overlay=true)
a = input.float(1.0, "Sensibilidad (múltiplo del ATR)", minval=0.1, step=0.1)
c = input.int(10, "Período del ATR", minval=1)
nLoss = a * ta.atr(c)
src = close
var float trail = na
p = nz(trail[1], src)
trail := src > p and src[1] > p ? math.max(p, src - nLoss) : src < p and src[1] < p ? math.min(p, src + nLoss) : src > p ? src - nLoss : src + nLoss
xu = ta.crossover(src, trail)
xd = ta.crossunder(src, trail)
buy = xu and src > trail
sell = xd and src < trail
plot(trail, "Stop dinámico", src > trail ? color.new(#26a69a, 0) : color.new(#ef5350, 0), 1)
plotshape(buy, "Compra", shape.labelup, location.belowbar, color.new(#26a69a, 0), text="Compra", textcolor=color.white, size=size.tiny)
plotshape(sell, "Venta", shape.labeldown, location.abovebar, color.new(#ef5350, 0), text="Venta", textcolor=color.white, size=size.tiny)
`},
    {id: 'chandelier', cat: 'trend', col: '#66bb6a', name: 'Chandelier Exit', desc: 'Stop de salida con ATR desde el máximo o mínimo reciente; cambia de lado y avisa la nueva dirección', art: 'psar', code: `//@version=5
indicator("Chandelier Exit", "CE", overlay=true)
len = input.int(22, "Período del ATR", minval=1)
mult = input.float(3.0, "Múltiplo del ATR", minval=0.1, step=0.1)
atr = mult * ta.atr(len)
var float longStop = na
var float shortStop = na
ls = ta.highest(close, len) - atr
ss = ta.lowest(close, len) + atr
lsp = nz(longStop[1], ls)
ssp = nz(shortStop[1], ss)
longStop := close[1] > lsp ? math.max(ls, lsp) : ls
shortStop := close[1] < ssp ? math.min(ss, ssp) : ss
var int dir = 1
dir := close > ssp ? 1 : close < lsp ? -1 : dir
plot(dir == 1 ? longStop : na, "Stop de largo", color.new(#26a69a, 0), 2, plot.style_linebr)
plot(dir == -1 ? shortStop : na, "Stop de corto", color.new(#ef5350, 0), 2, plot.style_linebr)
plotshape(dir == 1 and dir[1] == -1, "Cambio a largo", shape.labelup, location.belowbar, color.new(#26a69a, 0), text="Largo", textcolor=color.white, size=size.tiny)
plotshape(dir == -1 and dir[1] == 1, "Cambio a corto", shape.labeldown, location.abovebar, color.new(#ef5350, 0), text="Corto", textcolor=color.white, size=size.tiny)
`},
    {id: 'linreg', cat: 'trend', col: '#2962ff', name: 'Canal de regresión lineal', desc: 'Línea de tendencia estadística de las últimas N velas con bandas de desviación arriba y abajo', art: 'keltner', code: `//@version=5
indicator("Canal de regresión lineal", "Regresión", overlay=true, max_lines_count=10)
len = input.int(100, "Velas", minval=10)
k = input.float(2.0, "Desviaciones", minval=0.5, step=0.5)
mid = ta.linreg(close, len, 0)
mid0 = ta.linreg(close, len, len - 1)
dev = ta.stdev(close, len)
var line lm = na
var line lu = na
var line ld = na
if barstate.islast
    line.delete(lm)
    line.delete(lu)
    line.delete(ld)
    lm := line.new(bar_index - len + 1, mid0, bar_index, mid, color=color.new(#2962ff, 0), width=2)
    lu := line.new(bar_index - len + 1, mid0 + k * dev, bar_index, mid + k * dev, color=color.new(#ef5350, 20), style=line.style_dashed)
    ld := line.new(bar_index - len + 1, mid0 - k * dev, bar_index, mid - k * dev, color=color.new(#26a69a, 20), style=line.style_dashed)
`},
    {id: 'squeeze', cat: 'osc', col: '#26a69a', name: 'Squeeze Momentum', desc: 'Detecta la compresión de volatilidad (punto rojo) antes de un movimiento fuerte y su dirección con el histograma', art: 'macd', code: `//@version=5
indicator("Squeeze Momentum", "SQZMOM", overlay=false)
length = input.int(20, "Longitud de Bollinger", minval=1)
mult = input.float(2.0, "Múltiplo de Bollinger", step=0.1)
lengthKC = input.int(20, "Longitud de Keltner", minval=1)
multKC = input.float(1.5, "Múltiplo de Keltner", step=0.1)
basis = ta.sma(close, length)
dev = mult * ta.stdev(close, length)
upperBB = basis + dev
lowerBB = basis - dev
ma = ta.sma(close, lengthKC)
rangema = ta.sma(ta.tr(true), lengthKC)
upperKC = ma + rangema * multKC
lowerKC = ma - rangema * multKC
sqzOn = lowerBB > lowerKC and upperBB < upperKC
sqzOff = lowerBB < lowerKC and upperBB > upperKC
val = ta.linreg(close - math.avg(math.avg(ta.highest(high, lengthKC), ta.lowest(low, lengthKC)), ta.sma(close, lengthKC)), lengthKC, 0)
bcolor = val > 0 ? (val > nz(val[1]) ? color.new(#26a69a, 0) : color.new(#b2dfdb, 0)) : (val < nz(val[1]) ? color.new(#ef5350, 0) : color.new(#ffcdd2, 0))
plot(val, "Momentum", bcolor, 4, plot.style_histogram)
plot(0, "Compresión", sqzOn ? color.new(#ef5350, 0) : sqzOff ? color.new(#26a69a, 0) : color.new(#787b86, 0), 3, plot.style_cross)
`},
    {id: 'wavetrend', cat: 'osc', col: '#26a69a', name: 'WaveTrend', desc: 'Oscilador de LazyBear muy usado: cruces de sus dos líneas en sobrecompra o sobreventa marcan giros', art: 'stochrsi', code: `//@version=5
indicator("WaveTrend", "WT", overlay=false)
n1 = input.int(10, "Longitud del canal", minval=1)
n2 = input.int(21, "Longitud del promedio", minval=1)
ob = input.int(60, "Sobrecompra")
os = input.int(-60, "Sobreventa")
ap = hlc3
esa = ta.ema(ap, n1)
d = ta.ema(math.abs(ap - esa), n1)
ci = (ap - esa) / (0.015 * d)
wt1 = ta.ema(ci, n2)
wt2 = ta.sma(wt1, 4)
hline(0, "Cero", color.new(#787b86, 50))
hline(ob, "Sobrecompra", color.new(#ef5350, 40))
hline(os, "Sobreventa", color.new(#26a69a, 40))
plot(wt1 - wt2, "Diferencia", color.new(#2962ff, 60), style=plot.style_area)
plot(wt1, "WT1", color.new(#26a69a, 0), 2)
plot(wt2, "WT2", color.new(#ef5350, 0), 1)
plotshape(ta.crossover(wt1, wt2) and wt1 < os, "Giro alcista", shape.circle, location.bottom, color.new(#26a69a, 0), size=size.tiny)
plotshape(ta.crossunder(wt1, wt2) and wt1 > ob, "Giro bajista", shape.circle, location.top, color.new(#ef5350, 0), size=size.tiny)
`},
    {id: 'rsidiv', cat: 'osc', col: '#bb9cff', name: 'RSI con divergencias', desc: 'RSI que marca divergencias alcistas y bajistas entre el precio y el oscilador (señal clásica de giro)', art: 'rsi', code: `//@version=5
indicator("RSI con divergencias", "RSI Div", overlay=false)
len = input.int(14, "Período del RSI", minval=2)
lb = input.int(5, "Velas del pivote", minval=2)
r = ta.rsi(close, len)
hline(70, "Sobrecompra", color.new(#ef5350, 50))
hline(50, "Medio", color.new(#787b86, 70))
hline(30, "Sobreventa", color.new(#26a69a, 50))
plot(r, "RSI", color.new(#bb9cff, 0), 2)
ph = ta.pivothigh(r, lb, lb)
pl = ta.pivotlow(r, lb, lb)
rPL = ta.valuewhen(not na(pl), r[lb], 1)
pPL = ta.valuewhen(not na(pl), low[lb], 1)
rPH = ta.valuewhen(not na(ph), r[lb], 1)
pPH = ta.valuewhen(not na(ph), high[lb], 1)
bull = not na(pl) and r[lb] > rPL and low[lb] < pPL
bear = not na(ph) and r[lb] < rPH and high[lb] > pPH
plotshape(bull, "Divergencia alcista", shape.labelup, location.bottom, color.new(#26a69a, 0), offset=-lb, text="Alc", textcolor=color.white, size=size.tiny)
plotshape(bear, "Divergencia bajista", shape.labeldown, location.top, color.new(#ef5350, 0), offset=-lb, text="Baj", textcolor=color.white, size=size.tiny)
`},
    {id: 'vortexi', cat: 'osc', col: '#26a69a', name: 'Vortex Indicator (VI)', desc: 'VI+ y VI−: cuando VI+ cruza arriba de VI− empieza tendencia alcista, y al revés', art: 'adx', code: `//@version=5
indicator("Vortex Indicator", "VI", overlay=false)
len = input.int(14, "Período", minval=2)
vmp = math.sum(math.abs(high - low[1]), len)
vmm = math.sum(math.abs(low - high[1]), len)
trs = math.sum(ta.atr(1), len)
vip = vmp / trs
vim = vmm / trs
hline(1, "Uno", color.new(#787b86, 60))
plot(vip, "VI+", color.new(#26a69a, 0), 2)
plot(vim, "VI−", color.new(#ef5350, 0), 2)
plotshape(ta.crossover(vip, vim), "Cruce alcista", shape.circle, location.bottom, color.new(#26a69a, 0), size=size.tiny)
plotshape(ta.crossunder(vip, vim), "Cruce bajista", shape.circle, location.top, color.new(#ef5350, 0), size=size.tiny)
`},
    {id: 'aroon', cat: 'osc', col: '#ffa726', name: 'Aroon', desc: 'Mide cuántas velas pasaron desde el último máximo y mínimo: detecta el inicio y la fuerza de una tendencia', art: 'adx', code: `//@version=5
indicator("Aroon", overlay=false)
len = input.int(14, "Período", minval=1)
up = 100 * (ta.highestbars(high, len + 1) + len) / len
dn = 100 * (ta.lowestbars(low, len + 1) + len) / len
hline(70, "Fuerte", color.new(#787b86, 50))
hline(30, "Débil", color.new(#787b86, 50))
plot(up, "Aroon arriba", color.new(#26a69a, 0), 2)
plot(dn, "Aroon abajo", color.new(#ef5350, 0), 2)
`},
    {id: 'pdhl', cat: 'struct', col: '#90caf9', name: 'Máximo y mínimo del día y semana anterior', desc: 'Los niveles que más respetan los traders intradía: máximo/mínimo de ayer y de la semana pasada', art: 'donchian', code: `//@version=5
indicator("Máximo y mínimo del día y semana anterior", "PDH / PDL", overlay=true)
showW = input.bool(true, "Mostrar la semana anterior")
pdh = request.security(syminfo.tickerid, "D", high[1], lookahead=barmerge.lookahead_on)
pdl = request.security(syminfo.tickerid, "D", low[1], lookahead=barmerge.lookahead_on)
pwh = request.security(syminfo.tickerid, "W", high[1], lookahead=barmerge.lookahead_on)
pwl = request.security(syminfo.tickerid, "W", low[1], lookahead=barmerge.lookahead_on)
plot(pdh, "Máximo de ayer", color.new(#26a69a, 0), 1, plot.style_linebr)
plot(pdl, "Mínimo de ayer", color.new(#ef5350, 0), 1, plot.style_linebr)
plot(showW ? pwh : na, "Máximo de la semana pasada", color.new(#26a69a, 40), 2, plot.style_linebr)
plot(showW ? pwl : na, "Mínimo de la semana pasada", color.new(#ef5350, 40), 2, plot.style_linebr)
`},
    {id: 'srauto', cat: 'struct', col: '#ef5350', name: 'Soportes y resistencias automáticos', desc: 'Dibuja solo los niveles de los últimos pivotes altos (resistencias) y bajos (soportes)', art: 'dchan', code: `//@version=5
indicator("Soportes y resistencias automáticos", "S / R", overlay=true, max_lines_count=60)
lb = input.int(10, "Fuerza del pivote (velas)", minval=2)
n = input.int(5, "Niveles por lado", minval=1, maxval=20)
ph = ta.pivothigh(high, lb, lb)
pl = ta.pivotlow(low, lb, lb)
var res = array.new_line()
var sup = array.new_line()
if not na(ph)
    array.push(res, line.new(bar_index - lb, ph, bar_index, ph, extend=extend.right, color=color.new(#ef5350, 25), width=1, style=line.style_dashed))
    if array.size(res) > n
        line.delete(array.shift(res))
if not na(pl)
    array.push(sup, line.new(bar_index - lb, pl, bar_index, pl, extend=extend.right, color=color.new(#26a69a, 25), width=1, style=line.style_dashed))
    if array.size(sup) > n
        line.delete(array.shift(sup))
`},
    {id: 'zigzag', cat: 'struct', col: '#f5c568', name: 'ZigZag', desc: 'Une los máximos y mínimos importantes para ver la estructura del mercado (altos y bajos más altos o más bajos)', art: 'patterns', code: `//@version=5
indicator("ZigZag", overlay=true, max_lines_count=300)
dev = input.int(10, "Profundidad (velas)", minval=2)
col = input.color(#f5c568, "Color")
ph = ta.pivothigh(high, dev, dev)
pl = ta.pivotlow(low, dev, dev)
var float lp = na
var int lx = na
var float pp = na
var int px = na
var int ld = 0
var line cur = na
if not na(ph)
    if ld == 1
        if ph > lp
            line.delete(cur)
            cur := na(pp) ? na : line.new(px, pp, bar_index - dev, ph, color=col, width=2)
            lp := ph
            lx := bar_index - dev
    else
        pp := lp
        px := lx
        cur := na(lp) ? na : line.new(lx, lp, bar_index - dev, ph, color=col, width=2)
        lp := ph
        lx := bar_index - dev
        ld := 1
if not na(pl)
    if ld == -1
        if pl < lp
            line.delete(cur)
            cur := na(pp) ? na : line.new(px, pp, bar_index - dev, pl, color=col, width=2)
            lp := pl
            lx := bar_index - dev
    else
        pp := lp
        px := lx
        cur := na(lp) ? na : line.new(lx, lp, bar_index - dev, pl, color=col, width=2)
        lp := pl
        lx := bar_index - dev
        ld := -1
`},
    {id: 'fractals', cat: 'struct', col: '#b58dff', name: 'Fractales de Williams', desc: 'Marca los giros cortos del precio (un máximo o mínimo con velas más bajas o más altas a cada lado)', art: 'patterns', code: `//@version=5
indicator("Fractales de Williams", "Fractales", overlay=true)
n = input.int(2, "Velas a cada lado", minval=1)
up = ta.pivothigh(high, n, n)
dn = ta.pivotlow(low, n, n)
plotshape(not na(up), "Fractal alto", shape.triangledown, location.abovebar, color.new(#ef5350, 0), offset=-n, size=size.tiny)
plotshape(not na(dn), "Fractal bajo", shape.triangleup, location.belowbar, color.new(#26a69a, 0), offset=-n, size=size.tiny)
`},
    {id: 'rvol', cat: 'volume', col: '#f5c568', name: 'Volumen relativo (RVOL)', desc: 'Cuántas veces el volumen de la vela supera su media: confirma rupturas y detecta entradas de ballenas', art: 'volume', code: `//@version=5
indicator("Volumen relativo (RVOL)", "RVOL", overlay=false)
len = input.int(20, "Media de volumen", minval=1)
k = input.float(2.0, "Volumen alto (× lo normal)", minval=1, step=0.5)
rv = volume / ta.sma(volume, len)
hline(1, "Normal", color.new(#787b86, 50))
hline(k, "Alto", color.new(#f5c568, 40))
plot(rv, "RVOL", rv >= k ? color.new(#f5c568, 0) : close >= open ? color.new(#26a69a, 40) : color.new(#ef5350, 40), style=plot.style_columns)
`},
    {id: 'chop', cat: 'volat', col: '#4dd0e1', name: 'Índice de Choppiness', desc: 'Dice si el mercado está en rango (arriba de 61.8) o en tendencia (abajo de 38.2) para elegir la estrategia', art: 'atr', code: `//@version=5
indicator("Índice de Choppiness", "CHOP", overlay=false)
len = input.int(14, "Período", minval=2)
ch = 100 * math.log10(math.sum(ta.atr(1), len) / (ta.highest(high, len) - ta.lowest(low, len))) / math.log10(len)
hline(61.8, "Rango", color.new(#ef5350, 40))
hline(38.2, "Tendencia", color.new(#26a69a, 40))
plot(ch, "CHOP", color.new(#4dd0e1, 0), 2)
`},
    {id: 'dema', cat: 'trend', col: '#42a5f5', name: 'Media doble exponencial (DEMA)', desc: 'EMA con menos retraso: reacciona antes a los cambios de precio', art: 'ema20', code: `//@version=5
indicator("Media doble exponencial (DEMA)", "DEMA", overlay=true)
len = input.int(21, "Período", minval=2)
src = input.source(close, "Fuente")
col = input.color(#42a5f5, "Color")
e1 = ta.ema(src, len)
m = 2 * e1 - ta.ema(e1, len)
plot(m, "DEMA", col, 2)
`},
    {id: 'tema', cat: 'trend', col: '#7e57c2', name: 'Media triple exponencial (TEMA)', desc: 'Todavía más rápida que la DEMA, pensada para entradas cortas', art: 'ema20', code: `//@version=5
indicator("Media triple exponencial (TEMA)", "TEMA", overlay=true)
len = input.int(21, "Período", minval=2)
src = input.source(close, "Fuente")
col = input.color(#7e57c2, "Color")
e1 = ta.ema(src, len)
e2 = ta.ema(e1, len)
m = 3 * (e1 - e2) + ta.ema(e2, len)
plot(m, "TEMA", col, 2)
`},
    {id: 'vwma', cat: 'trend', col: '#ff7043', name: 'Media ponderada por volumen (VWMA)', desc: 'Media que da más peso a las velas con más volumen', art: 'ema20', code: `//@version=5
indicator("Media ponderada por volumen (VWMA)", "VWMA", overlay=true)
len = input.int(20, "Período", minval=2)
src = input.source(close, "Fuente")
col = input.color(#ff7043, "Color")
m = ta.sma(src * volume, len) / ta.sma(volume, len)
plot(m, "VWMA", col, 2)
`},
    {id: 'alma', cat: 'trend', col: '#ec407a', name: 'Media de Arnaud Legoux (ALMA)', desc: 'Media suave y con poco retraso, con peso ajustable hacia las velas recientes', art: 'ema20', code: `//@version=5
indicator("Media de Arnaud Legoux (ALMA)", "ALMA", overlay=true)
len = input.int(50, "Período", minval=2)
off = input.float(0.85, "Desplazamiento", minval=0, maxval=1, step=0.05)
sig = input.float(6.0, "Sigma", minval=0.1, step=0.5)
src = input.source(close, "Fuente")
col = input.color(#ec407a, "Color")
m = off * (len - 1)
s = len / sig
sum = 0.0
peso = 0.0
for i = 0 to len - 1
    w = math.exp(-math.pow(i - m, 2) / (2 * s * s))
    sum += src[len - 1 - i] * w
    peso += w
plot(sum / peso, "ALMA", col, 2)
`},
    {id: 'kama', cat: 'trend', col: '#ffca28', name: 'Media adaptativa de Kaufman (KAMA)', desc: 'Se pega al precio en tendencia y se aplana cuando hay rango, para evitar señales falsas', art: 'ema20', code: `//@version=5
indicator("Media adaptativa de Kaufman (KAMA)", "KAMA", overlay=true)
len = input.int(10, "Período de eficiencia", minval=2)
fast = input.int(2, "EMA rápida", minval=1)
slow = input.int(30, "EMA lenta", minval=2)
col = input.color(#ffca28, "Color")
cambio = math.abs(close - close[len])
ruido = math.sum(math.abs(close - close[1]), len)
er = ruido != 0 ? cambio / ruido : 0
sc = math.pow(er * (2.0 / (fast + 1) - 2.0 / (slow + 1)) + 2.0 / (slow + 1), 2)
var float k = na
k := na(ruido) ? na : na(k[1]) ? close : k[1] + sc * (close - k[1])
plot(k, "KAMA", col, 2)
`},
    {id: 'alligator', cat: 'trend', col: '#26a69a', name: 'Alligator de Williams', desc: 'Mandíbula, dientes y labios: líneas juntas es rango, abiertas es tendencia', art: 'cross', code: `//@version=5
indicator("Alligator de Williams", "Alligator", overlay=true)
jl = input.int(13, "Mandíbula", minval=1)
tl = input.int(8, "Dientes", minval=1)
ll = input.int(5, "Labios", minval=1)
plot(ta.rma(hl2, jl), "Mandíbula", color.new(#2962ff, 0), 2, offset=8)
plot(ta.rma(hl2, tl), "Dientes", color.new(#ef5350, 0), 2, offset=5)
plot(ta.rma(hl2, ll), "Labios", color.new(#26a69a, 0), 2, offset=3)
`},
    {id: 'tsi', cat: 'osc', col: '#2962ff', name: 'True Strength Index (TSI)', desc: 'Momentum doblemente suavizado; sus cruces con la señal marcan cambios de impulso', art: 'macd', code: `//@version=5
indicator("True Strength Index (TSI)", "TSI", overlay=false)
r = input.int(25, "Suavizado largo", minval=1)
s = input.int(13, "Suavizado corto", minval=1)
sl = input.int(13, "Señal", minval=1)
pc = ta.change(close)
t = 100 * ta.ema(ta.ema(pc, r), s) / ta.ema(ta.ema(math.abs(pc), r), s)
hline(0, "Cero", color.new(#787b86, 50))
plot(t, "TSI", color.new(#2962ff, 0), 2)
plot(ta.ema(t, sl), "Señal", color.new(#ef5350, 0), 1)
`},
    {id: 'uo', cat: 'osc', col: '#ef5350', name: 'Oscilador Último (UO)', desc: 'Combina tres plazos (7, 14 y 28) para filtrar señales falsas de sobrecompra y sobreventa', art: 'rsi', code: `//@version=5
indicator("Oscilador Último (UO)", "UO", overlay=false)
a = input.int(7, "Corto", minval=1)
b = input.int(14, "Medio", minval=1)
c = input.int(28, "Largo", minval=1)
hi = math.max(high, nz(close[1], high))
lo = math.min(low, nz(close[1], low))
bp = close - lo
tr_ = hi - lo
x = math.sum(bp, a) / math.sum(tr_, a)
y = math.sum(bp, b) / math.sum(tr_, b)
z = math.sum(bp, c) / math.sum(tr_, c)
hline(70, "Sobrecompra", color.new(#ef5350, 50))
hline(30, "Sobreventa", color.new(#26a69a, 50))
plot(100 * (4 * x + 2 * y + z) / 7, "UO", color.new(#ef5350, 0), 2)
`},
    {id: 'fisher', cat: 'osc', col: '#26c6da', name: 'Transformada de Fisher', desc: 'Hace más claros los giros del precio; el cruce de sus dos líneas es la señal', art: 'stochrsi', code: `//@version=5
indicator("Transformada de Fisher", "Fisher", overlay=false)
len = input.int(10, "Período", minval=2)
hh = ta.highest(hl2, len)
ll = ta.lowest(hl2, len)
var float v = 0.0
v := 0.66 * ((hl2 - ll) / math.max(hh - ll, syminfo.mintick) - 0.5) + 0.67 * nz(v[1])
v := v > 0.99 ? 0.999 : v < -0.99 ? -0.999 : v
var float f = 0.0
f := 0.5 * math.log((1 + v) / (1 - v)) + 0.5 * nz(f[1])
hline(0, "Cero", color.new(#787b86, 50))
plot(f, "Fisher", color.new(#26c6da, 0), 2)
plot(f[1], "Disparo", color.new(#ffa726, 0), 1)
`},
    {id: 'trix', cat: 'osc', col: '#ab47bc', name: 'TRIX', desc: 'Cambio de una media triple: filtra el ruido y muestra el impulso de fondo', art: 'macd', code: `//@version=5
indicator("TRIX", "TRIX", overlay=false)
len = input.int(18, "Período", minval=1)
sl = input.int(9, "Señal", minval=1)
t = 10000 * ta.change(ta.ema(ta.ema(ta.ema(math.log(close), len), len), len))
hline(0, "Cero", color.new(#787b86, 50))
plot(t, "TRIX", color.new(#ab47bc, 0), 2)
plot(ta.ema(t, sl), "Señal", color.new(#ffa726, 0), 1)
`},
    {id: 'cmo', cat: 'osc', col: '#ffa726', name: 'Oscilador de Momentum de Chande (CMO)', desc: 'Fuerza de subidas contra bajadas, de −100 a +100', art: 'rsi', code: `//@version=5
indicator("Oscilador de Momentum de Chande (CMO)", "CMO", overlay=false)
len = input.int(9, "Período", minval=1)
d = ta.change(close)
su = math.sum(math.max(d, 0), len)
sd = math.sum(math.max(-d, 0), len)
hline(50, "Sobrecompra", color.new(#ef5350, 50))
hline(0, "Cero", color.new(#787b86, 60))
hline(-50, "Sobreventa", color.new(#26a69a, 50))
plot(100 * (su - sd) / (su + sd), "CMO", color.new(#ffa726, 0), 2)
`},
    {id: 'coppock', cat: 'osc', col: '#66bb6a', name: 'Curva de Coppock', desc: 'Indicador de largo plazo para detectar suelos de mercado cuando gira desde abajo de cero', art: 'macd', code: `//@version=5
indicator("Curva de Coppock", "Coppock", overlay=false)
w = input.int(10, "Media ponderada", minval=1)
a = input.int(14, "ROC largo", minval=1)
b = input.int(11, "ROC corto", minval=1)
c = ta.wma(ta.roc(close, a) + ta.roc(close, b), w)
hline(0, "Cero", color.new(#787b86, 50))
plot(c, "Coppock", color.new(#66bb6a, 0), 2)
`},
    {id: 'dpo', cat: 'osc', col: '#90caf9', name: 'Oscilador sin tendencia (DPO)', desc: 'Quita la tendencia para ver los ciclos cortos del precio', art: 'macd', code: `//@version=5
indicator("Oscilador sin tendencia (DPO)", "DPO", overlay=false)
len = input.int(21, "Período", minval=2)
back = math.floor(len / 2) + 1
d = close - ta.sma(close, len)[back]
hline(0, "Cero", color.new(#787b86, 50))
plot(d, "DPO", color.new(#90caf9, 0), 2)
`},
    {id: 'adl', cat: 'volume', col: '#26a69a', name: 'Acumulación / Distribución (A/D)', desc: 'Suma el volumen según dónde cierra cada vela: muestra si entra o sale dinero', art: 'obv', code: `//@version=5
indicator("Acumulación / Distribución (A/D)", "A/D", overlay=false)
rango = high - low
mf = rango != 0 ? ((close - low) - (high - close)) / rango * volume : 0
plot(ta.cum(mf), "A/D", color.new(#26a69a, 0), 2)
`},
    {id: 'chaikinosc', cat: 'volume', col: '#ef5350', name: 'Oscilador de Chaikin', desc: 'Impulso de la Acumulación / Distribución: anticipa cambios en la presión de compra', art: 'macd', code: `//@version=5
indicator("Oscilador de Chaikin", "Chaikin", overlay=false)
f = input.int(3, "Rápida", minval=1)
s = input.int(10, "Lenta", minval=2)
rango = high - low
ad = ta.cum(rango != 0 ? ((close - low) - (high - close)) / rango * volume : 0)
hline(0, "Cero", color.new(#787b86, 50))
plot(ta.ema(ad, f) - ta.ema(ad, s), "Chaikin", color.new(#ef5350, 0), 2)
`},
    {id: 'efi', cat: 'volume', col: '#ff7043', name: 'Índice de fuerza de Elder', desc: 'Junta cambio de precio y volumen para medir la fuerza de compradores o vendedores', art: 'volume', code: `//@version=5
indicator("Índice de fuerza de Elder", "Force", overlay=false)
len = input.int(13, "Período", minval=1)
f = ta.ema(ta.change(close) * volume, len)
hline(0, "Cero", color.new(#787b86, 50))
plot(f, "Fuerza", f >= 0 ? color.new(#26a69a, 0) : color.new(#ef5350, 0), 2, plot.style_histogram)
`},
    {id: 'pvt', cat: 'volume', col: '#42a5f5', name: 'Tendencia precio-volumen (PVT)', desc: 'Parecido al OBV, pero suma el volumen en proporción a cuánto se movió el precio', art: 'obv', code: `//@version=5
indicator("Tendencia precio-volumen (PVT)", "PVT", overlay=false)
plot(ta.cum(nz(ta.change(close) / close[1] * volume)), "PVT", color.new(#42a5f5, 0), 2)
`},
    {id: 'bbpct', cat: 'volat', col: '#26c6da', name: 'Bollinger %B', desc: 'Dónde está el precio dentro de las Bandas de Bollinger (arriba de 1 o abajo de 0 está fuera)', art: 'rsi', code: `//@version=5
indicator("Bollinger %B", "%B", overlay=false)
len = input.int(20, "Período", minval=2)
k = input.float(2.0, "Desviaciones", minval=0.5, step=0.5)
b = ta.sma(close, len)
d = k * ta.stdev(close, len)
hline(1, "Banda superior", color.new(#ef5350, 50))
hline(0.5, "Media", color.new(#787b86, 60))
hline(0, "Banda inferior", color.new(#26a69a, 50))
plot((close - (b - d)) / (2 * d), "%B", color.new(#26c6da, 0), 2)
`},
    {id: 'bbw', cat: 'volat', col: '#ffb74d', name: 'Ancho de Bollinger (BBW)', desc: 'Qué tan abiertas están las bandas: cuando se aprietan suele venir un movimiento fuerte', art: 'atr', code: `//@version=5
indicator("Ancho de Bollinger (BBW)", "BBW", overlay=false)
len = input.int(20, "Período", minval=2)
k = input.float(2.0, "Desviaciones", minval=0.5, step=0.5)
plot(2 * k * ta.stdev(close, len) / ta.sma(close, len) * 100, "Ancho %", color.new(#ffb74d, 0), 2)
`},
    {id: 'envelope', cat: 'volat', col: '#7e57c2', name: 'Envolventes de media móvil', desc: 'Dos bandas a un porcentaje fijo arriba y abajo de la media', art: 'keltner', code: `//@version=5
indicator("Envolventes de media móvil", "Envolventes", overlay=true)
len = input.int(20, "Período", minval=1)
pct = input.float(2.5, "Distancia %", minval=0.1, step=0.1)
b = ta.sma(close, len)
u = plot(b * (1 + pct / 100), "Superior", color.new(#7e57c2, 0), 1)
plot(b, "Media", color.new(#ffa726, 0), 1)
l = plot(b * (1 - pct / 100), "Inferior", color.new(#7e57c2, 0), 1)
fill(u, l, color.new(#7e57c2, 92), "Fondo")
`}
  ];
})(typeof self !== 'undefined' ? self : this);
