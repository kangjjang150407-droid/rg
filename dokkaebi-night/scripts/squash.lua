-- 쫀득한 움직임: 노트를 칠 때마다 스프링으로 늘어났다 눌리며 되돌아온다. 어떤 캐릭터에도 적용된다.
-- 발끝을 고정점으로 삼아 늘이고 기울이므로 바닥에서 뜨지 않는다.
local POWER = 1.0      -- 전체 세기(0이면 끔)
local SPEED = 3.1      -- 출렁이는 빠르기(초당 횟수)
local DAMP = 0.34      -- 작을수록 오래 출렁인다
local CAMERA = 16      -- 노트 방향으로 카메라가 끌리는 거리(px)

-- 방향별: 옆 이동, 위아래 이동(키 대비), 늘어남, 기울기(도)
local DIR = {
	[0] = { -0.045, 0, -0.045, -3.2 },
	[1] = { 0, 0.006, -0.120, 0.8 },
	[2] = { 0, -0.012, 0.115, -0.8 },
	[3] = { 0.045, 0, -0.045, 3.2 },
}
local KEYS = { 'x', 'y', 's', 'a' }
local who, cam, ready = {}, { x = 0, y = 0, tx = 0, ty = 0 }, false

local function capture(name)
	local c = { name = name, pos = {}, vel = {}, goal = {}, hold = 0 }
	for _, k in ipairs(KEYS) do c.pos[k], c.vel[k], c.goal[k] = 0, 0, 0 end
	c.x, c.y = getProperty(name .. '.x'), getProperty(name .. '.y')
	c.sx, c.sy = getProperty(name .. '.scale.x'), getProperty(name .. '.scale.y')
	c.h = getProperty(name .. '.frameHeight') * c.sy
	who[name] = c
end

function onCreatePost()
	capture('dad')
	capture('boyfriend')
	ready = true
end

function onEvent(name)
	if name == 'Change Character' and ready then
		capture('dad')
		capture('boyfriend')
	end
end

local function hit(name, dir, sustain)
	local c, d = who[name], DIR[dir % 4]
	if not c or not d then return end
	c.hold = stepCrochet * 0.001 * 3
	for i, k in ipairs(KEYS) do
		c.goal[k] = d[i] * 0.5 -- 노래하는 동안 살짝 남아 있는 자세
		if sustain then
			c.vel[k] = c.vel[k] + d[i] * 2.2 -- 길게 끌 때는 잔떨림만
		else
			c.pos[k] = c.pos[k] * 0.35 + d[i] * 0.55 -- 즉시 반응하고
			c.vel[k] = d[i] * 15                     -- 지나쳤다가 돌아온다
		end
	end
	if not sustain then
		-- 그림이 바뀌는 순간 반대로 한 번 눌러 새 포즈로 튀어나오는 느낌을 준다.
		c.vel.s = c.vel.s + (d[3] >= 0 and 0.9 or -0.5)
	end
	cam.tx = (dir % 4 == 0 and -CAMERA) or (dir % 4 == 3 and CAMERA) or 0
	cam.ty = (dir % 4 == 2 and -CAMERA) or (dir % 4 == 1 and CAMERA) or 0
end

function opponentNoteHit(id, dir, noteType, sustain)
	hit('dad', dir, sustain)
end

function goodNoteHit(id, dir, noteType, sustain)
	hit('boyfriend', dir, sustain)
end

function noteMiss(id, dir)
	local c = who.boyfriend
	if c then
		c.hold = 0.25
		c.goal.x, c.goal.y, c.goal.s, c.goal.a = 0.015, 0, -0.05, 2
		c.vel.x, c.vel.s, c.vel.a = 0.5, -1.6, 45
	end
end

function onBeatHit()
	for _, c in pairs(who) do
		if c.hold <= 0 then -- 쉬는 동안에는 박자에 맞춰 까딱인다
			c.vel.s = c.vel.s - (curBeat % 2 == 0 and 0.55 or 0.32)
		end
	end
end

function onUpdatePost(elapsed)
	if not ready then return end
	local dt = math.min(elapsed, 0.05)
	local n = math.max(1, math.ceil(dt * 120))
	local h, w = dt / n, SPEED * 2 * math.pi
	for _, c in pairs(who) do
		c.hold = c.hold - dt
		if c.hold <= 0 then
			for _, k in ipairs(KEYS) do c.goal[k] = 0 end
		end
		for _ = 1, n do
			for _, k in ipairs(KEYS) do
				c.vel[k] = c.vel[k] + ((c.goal[k] - c.pos[k]) * w * w - c.vel[k] * 2 * DAMP * w) * h
				c.pos[k] = c.pos[k] + c.vel[k] * h
			end
		end
		local s = math.max(-0.24, math.min(0.24, c.pos.s * POWER))
		local a = math.max(-9, math.min(9, c.pos.a * POWER))
		local r, tall = math.rad(a), c.h * (1 + s)
		setProperty(c.name .. '.scale.x', c.sx * (1 - s * 0.75)) -- 부피가 유지되게 반대로
		setProperty(c.name .. '.scale.y', c.sy * (1 + s))
		setProperty(c.name .. '.angle', a)
		setProperty(c.name .. '.x', c.x + c.pos.x * c.h * POWER + math.sin(r) * tall / 2)
		setProperty(c.name .. '.y', c.y + math.min(0, c.pos.y * c.h * POWER) + c.h / 2 - math.cos(r) * tall / 2)
	end
	if who.dad.hold <= 0 and who.boyfriend.hold <= 0 then cam.tx, cam.ty = 0, 0 end
	local f = 1 - math.exp(-dt * 9)
	cam.x, cam.y = cam.x + (cam.tx - cam.x) * f, cam.y + (cam.ty - cam.y) * f
	setProperty('camGame.targetOffset.x', cam.x)
	setProperty('camGame.targetOffset.y', cam.y)
end
