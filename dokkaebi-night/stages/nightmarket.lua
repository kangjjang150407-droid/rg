-- 도깨비 야시장 스테이지: 배경, 도깨비불 정령, 곡 제목 카드
local TITLES = { yasijang = '야시장', bangmangi = '방망이', dokkaebibul = '도깨비불' }
local WISPS = { { -60, 330 }, { 620, 250 }, { 1290, 340 } }

local function layer(tag, x, y, scroll, front)
	makeLuaSprite(tag, 'nightmarket/' .. tag, x, y)
	setScrollFactor(tag, scroll, scroll)
	addLuaSprite(tag, front or false)
end

function onCreate()
	layer('sky', -640, -460, 0.15)
	layer('roofs', -640, 0, 0.5)
	layer('stalls', -640, -25, 0.85)
	layer('ground', -640, 745, 1)
	for i, p in ipairs(WISPS) do
		local tag = 'wisp' .. i
		makeAnimatedLuaSprite(tag, 'nightmarket/wisp', p[1], p[2])
		addAnimationByPrefix(tag, 'burn', 'wisp', 10, true)
		setScrollFactor(tag, 0.9, 0.9)
		addLuaSprite(tag, false)
	end
	layer('lanterns', -640, -330, 1.2, true)
end

function onCreatePost()
	-- 한글 글꼴은 모드에 포함된 BlackHanSans를 쓴다.
	local key = string.lower(songName or '')
	makeLuaText('cardTitle', TITLES[key] or songName, 600, -620, 290)
	setTextFont('cardTitle', 'BlackHanSans.ttf')
	setTextSize('cardTitle', 84)
	setTextColor('cardTitle', 'FFCF4A')
	setTextBorder('cardTitle', 5, '150D22')
	setTextAlignment('cardTitle', 'left')
	setObjectCamera('cardTitle', 'other')
	addLuaText('cardTitle')
	makeLuaText('cardSub', '상대: 깨비', 600, -620, 395)
	setTextFont('cardSub', 'BlackHanSans.ttf')
	setTextSize('cardSub', 36)
	setTextBorder('cardSub', 3, '150D22')
	setTextAlignment('cardSub', 'left')
	setObjectCamera('cardSub', 'other')
	addLuaText('cardSub')
end

function onSongStart()
	doTweenX('cardIn', 'cardTitle', 50, 0.6, 'backOut')
	doTweenX('cardSubIn', 'cardSub', 54, 0.8, 'backOut')
	runTimer('cardOut', 3)
end

function onTimerCompleted(tag)
	if tag == 'cardOut' then
		doTweenX('cardBye', 'cardTitle', -620, 0.6, 'backIn')
		doTweenX('cardSubBye', 'cardSub', -620, 0.5, 'backIn')
	end
end

function onUpdate()
	local beat = getSongPosition() / crochet
	for i, p in ipairs(WISPS) do
		setProperty('wisp' .. i .. '.y', p[2] + math.sin(beat * math.pi / 2 + i * 1.7) * 26)
		setProperty('wisp' .. i .. '.x', p[1] + math.cos(beat * math.pi / 4 + i) * 18)
	end
end
